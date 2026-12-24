import { prefersReducedMotion } from '@/platform'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import type { CaseSectionId, CaseSectionSpec, Lang, RoomId } from '@/domain'
import { ROOM_EXIT_HOLD_MS } from '../../roomMotion'
import { observeRail } from './observeRail'
import {
  computeScrollProgress,
  interpolateCenter,
  measureRailGeometry,
  measureSectionStops,
  sameGeometry,
  sameStopsCache,
  type RailGeometry,
  type StopsCache,
} from './railGeometry'

export interface UseCaseStudyRailOptions {
  readonly scrollerRef: RefObject<HTMLDivElement | null>
  readonly sections: readonly CaseSectionSpec[]
  readonly active: boolean
  readonly lang: Lang
  readonly roomId: RoomId
}

export interface UseCaseStudyRailResult {
  readonly activeSection: CaseSectionId
  readonly geometry: RailGeometry
  readonly railRef: RefObject<HTMLElement | null>
  readonly fillLineRef: RefObject<SVGLineElement | null>
  readonly runnerRef: RefObject<HTMLSpanElement | null>
  readonly setButtonRef: (id: CaseSectionId) => (el: HTMLButtonElement | null) => void
  readonly jumpToSection: (id: CaseSectionId) => void
  readonly isPinned: () => boolean
}

export function useCaseStudyRail({
  scrollerRef,
  sections,
  active,
  lang,
  roomId,
}: UseCaseStudyRailOptions): UseCaseStudyRailResult {
  const firstId = sections[0]?.id ?? 'overview'
  const [activeSection, setActiveSection] = useState<CaseSectionId>(firstId)
  const [geometry, setGeometry] = useState<RailGeometry>(() => ({
    startY: 0,
    endY: 0,
    height: 1,
    centers: sections.map(() => 0),
  }))

  const railRef = useRef<HTMLElement | null>(null)
  const buttonMapRef = useRef<Map<CaseSectionId, HTMLButtonElement | null>>(new Map())
  const fillLineRef = useRef<SVGLineElement | null>(null)
  const runnerRef = useRef<HTMLSpanElement | null>(null)
  const geometryRef = useRef<RailGeometry>(geometry)
  const stopsCacheRef = useRef<StopsCache | null>(null)
  const progressRef = useRef<number>(0)
  const pinRef = useRef<{ id: CaseSectionId; until: number } | null>(null)
  const wasActiveRef = useRef<boolean>(false)
  const lastLayoutKeyRef = useRef<string>(`${roomId}:${lang}`)
  const applyRailVisual = useCallback(
    (progress: number, nextGeom: RailGeometry = geometryRef.current) => {
      const clamped = Math.max(0, Math.min(Math.max(0, sections.length - 1), progress))
      progressRef.current = clamped
      const ny = interpolateCenter(nextGeom.centers, clamped)
      fillLineRef.current?.setAttribute('y2', ny.toFixed(2))
      if (runnerRef.current) {
        runnerRef.current.style.transform = `translate3d(0, ${ny.toFixed(2)}px, 0)`
      }
    },
    [sections.length],
  )

  const syncRailFromCachedStops = useCallback(
    (nextGeom: RailGeometry = geometryRef.current) => {
      const scroller = scrollerRef.current
      const cache = stopsCacheRef.current
      if (!scroller || !cache || sections.length === 0) return

      // Single DOM read against cached stops/maxScroll; zero DOM geometry queries during scroll.
      const scrollTop = scroller.scrollTop
      const progress = computeScrollProgress(scrollTop, cache.maxScroll, cache.stops)

      applyRailVisual(progress, nextGeom)

      const pin = pinRef.current
      if (pin && performance.now() < pin.until) {
        setActiveSection((prev) => (prev === pin.id ? prev : pin.id))
        return
      }
      pinRef.current = null

      const nearestIdx =
        scrollTop >= cache.maxScroll - 24
          ? sections.length - 1
          : Math.max(0, Math.min(sections.length - 1, Math.round(progress)))
      const nearest = sections[nearestIdx]
      if (nearest) {
        setActiveSection((prev) => (prev === nearest.id ? prev : nearest.id))
      }
    },
    [scrollerRef, sections, applyRailVisual],
  )

  const measure = useCallback((contentChanged: boolean) => {
    const next = measureRailGeometry(railRef.current, sections, buttonMapRef.current)
    geometryRef.current = next
    setGeometry(previous => sameGeometry(previous, next) ? previous : next)

    const scroller = scrollerRef.current
    if (!scroller || !sections.length) {
      applyRailVisual(progressRef.current, next)
      return
    }

    const previous = stopsCacheRef.current
    const stops = measureSectionStops(scroller, sections)
    stopsCacheRef.current = stops
    // A rail-only resize can move the buttons without invalidating a pending jump.
    const pin = pinRef.current
    if (pin && performance.now() < pin.until && !contentChanged &&
        previous && sameStopsCache(previous, stops)) {
      applyRailVisual(progressRef.current, next)
      return
    }
    pinRef.current = null
    syncRailFromCachedStops(next)
  }, [sections, scrollerRef, applyRailVisual, syncRailFromCachedStops])

  useLayoutEffect(() => {
    if (!active) return
    const key = `${roomId}:${lang}`
    if (wasActiveRef.current && key !== lastLayoutKeyRef.current) measure(true)
    lastLayoutKeyRef.current = key
  }, [active, roomId, lang, measure])

  // React may write the initial SVG position again after reconciling geometry.
  useLayoutEffect(() => {
    if (active) applyRailVisual(progressRef.current, geometry)
  }, [active, geometry, applyRailVisual])

  useEffect(() => {
    if (!active) {
      if (!wasActiveRef.current) return
      wasActiveRef.current = false
      const timer = window.setTimeout(() => {
        setActiveSection(firstId)
        applyRailVisual(0)
      }, ROOM_EXIT_HOLD_MS)
      return () => window.clearTimeout(timer)
    }

    // RoomShell resets scroll on entry in a layout effect.
    wasActiveRef.current = true
    measure(true)
    const scroller = scrollerRef.current
    if (!scroller) return
    const cancelJump = () => { pinRef.current = null }
    const unsubscribe = observeRail({
      scroller,
      rail: railRef.current,
      buttons: buttonMapRef.current.values(),
      measure,
      scroll: syncRailFromCachedStops,
      cancelJump,
    })
    return () => {
      unsubscribe()
      cancelJump()
      stopsCacheRef.current = null
    }
  }, [active, firstId, scrollerRef, applyRailVisual, measure, syncRailFromCachedStops])

  const setButtonRef = useCallback(
    (id: CaseSectionId) => (el: HTMLButtonElement | null) => {
      if (el) buttonMapRef.current.set(id, el)
      else buttonMapRef.current.delete(id)
    },
    [],
  )

  const jumpToSection = useCallback(
    (secId: CaseSectionId) => {
      if (!active) return
      const scroller = scrollerRef.current
      if (!scroller) return
      const idx = sections.findIndex((s) => s.id === secId)
      pinRef.current = { id: secId, until: performance.now() + 900 }
      setActiveSection(secId)
      if (idx >= 0) applyRailVisual(idx)

      const target = scroller.querySelector<HTMLElement>(`[data-sec="${secId}"]`)
      if (!target) return
      const relTop =
        target.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop
      const reduced = prefersReducedMotion()
      scroller.scrollTo({
        top: Math.max(0, relTop - 28),
        behavior: reduced ? 'auto' : 'smooth',
      })
    },
    [active, scrollerRef, sections, applyRailVisual],
  )

  const isPinned = useCallback(() => pinRef.current !== null, [])

  return {
    activeSection,
    geometry,
    railRef,
    fillLineRef,
    runnerRef,
    setButtonRef,
    jumpToSection,
    isPinned,
  }
}
