import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import type { CaseSectionId, CaseSectionSpec, Lang, RoomId } from '@/domain'

export interface RailGeometry {
  readonly startY: number
  readonly endY: number
  readonly height: number
  readonly centers: readonly number[]
}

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

const SCROLL_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  ' ',
  'Spacebar',
  'Home',
  'End',
])

function isScrollKey(event: KeyboardEvent): boolean {
  return SCROLL_KEYS.has(event.key) || event.code === 'Space'
}

function measureButtonCenter(
  btn: HTMLButtonElement | null | undefined,
  rail: HTMLElement | null,
  railRect: DOMRect | undefined,
): number | null {
  if (!btn) return null
  if (btn.offsetHeight > 0) {
    if (!railRect || (rail && btn.offsetParent === rail)) {
      return btn.offsetTop + btn.offsetHeight / 2
    }
    const btnRect = btn.getBoundingClientRect()
    return btnRect.top - railRect.top + btnRect.height / 2
  }
  if (!railRect) return null
  const btnRect = btn.getBoundingClientRect()
  return btnRect.height > 0 ? btnRect.top - railRect.top + btnRect.height / 2 : null
}

function measureRailGeometry(
  rail: HTMLElement | null,
  sections: readonly CaseSectionSpec[],
  buttonMap: ReadonlyMap<CaseSectionId, HTMLButtonElement | null>,
): RailGeometry {
  if (sections.length === 0) {
    return { startY: 0, endY: 0, height: 1, centers: [] }
  }

  const railRect = rail?.getBoundingClientRect()
  const centers: number[] = []
  let hasMeasuredLayout = false

  for (const section of sections) {
    const measured = measureButtonCenter(buttonMap.get(section.id), rail, railRect)
    if (measured !== null) {
      hasMeasuredLayout = true
      centers.push(measured)
    } else {
      centers.push(0)
    }
  }

  if (!hasMeasuredLayout) {
    return { startY: 0, endY: 0, height: 1, centers: sections.map(() => 0) }
  }

  const startY = centers[0] ?? 0
  const endY = centers[centers.length - 1] ?? startY
  const measuredHeight =
    rail && rail.offsetHeight > 0 ? rail.offsetHeight : Math.max(endY + startY, 1)

  return { startY, endY, height: Math.max(1, measuredHeight), centers }
}

function sameGeometry(a: RailGeometry, b: RailGeometry): boolean {
  if (
    Math.abs(a.startY - b.startY) > 0.25 ||
    Math.abs(a.endY - b.endY) > 0.25 ||
    Math.abs(a.height - b.height) > 0.25 ||
    a.centers.length !== b.centers.length
  ) {
    return false
  }
  return a.centers.every((val, i) => Math.abs(val - (b.centers[i] ?? 0)) <= 0.25)
}

function interpolateCenter(centers: readonly number[], progress: number): number {
  const first = centers[0]
  if (first === undefined) return 0
  if (centers.length === 1) return first
  const clamped = Math.max(0, Math.min(centers.length - 1, progress))
  const lo = Math.floor(clamped)
  const hi = Math.min(centers.length - 1, lo + 1)
  const loVal = centers[lo] ?? first
  const hiVal = centers[hi] ?? loVal
  return loVal + (hiVal - loVal) * (clamped - lo)
}

function computeSectionStops(
  scroller: HTMLElement,
  sections: readonly CaseSectionSpec[],
  maxScroll: number,
): number[] {
  const scrollerRect = scroller.getBoundingClientRect()
  const scrollTop = scroller.scrollTop
  const anchorOffset = Math.min(240, scroller.clientHeight * 0.34)
  const denom = Math.max(1, sections.length - 1)

  const stops = sections.map((sec, idx) => {
    if (idx === 0) return 0
    const el = scroller.querySelector<HTMLElement>(`[data-sec="${sec.id}"]`)
    if (!el) return (idx / denom) * maxScroll
    const rawTop =
      el.getBoundingClientRect().top - scrollerRect.top + scrollTop - anchorOffset
    return Math.max(0, Math.min(maxScroll, rawTop))
  })

  for (let i = 1; i < stops.length; i++) {
    const prev = stops[i - 1] ?? 0
    const cur = stops[i] ?? prev
    if (cur <= prev + 8) {
      stops[i] = Math.min(maxScroll, prev + Math.max(16, maxScroll * 0.35))
    }
  }
  return stops
}

function computeScrollProgress(
  scrollTop: number,
  maxScroll: number,
  stops: readonly number[],
): number {
  if (stops.length <= 1) return 0
  if (scrollTop >= maxScroll - 14) return stops.length - 1

  let progress = 0
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i] ?? 0
    const b = stops[i + 1] ?? a
    if (scrollTop >= a && scrollTop <= b) {
      return i + (scrollTop - a) / Math.max(1, b - a)
    }
    if (scrollTop > b) {
      progress = i + 1
    }
  }
  return progress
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
  const progressRef = useRef<number>(0)
  const scrollRafRef = useRef<number>(0)
  const pinRef = useRef<{ id: CaseSectionId; until: number } | null>(null)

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

  const syncRailFromScroll = useCallback(() => {
    const scroller = scrollerRef.current
    if (!scroller || sections.length === 0) return

    const scrollTop = scroller.scrollTop
    const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight)
    const stops = computeSectionStops(scroller, sections, maxScroll)
    const progress = computeScrollProgress(scrollTop, maxScroll, stops)

    applyRailVisual(progress)

    const pin = pinRef.current
    if (pin && performance.now() < pin.until) {
      setActiveSection(pin.id)
      return
    }
    pinRef.current = null

    const nearestIdx =
      scrollTop >= maxScroll - 24
        ? sections.length - 1
        : Math.max(0, Math.min(sections.length - 1, Math.round(progress)))
    const nearest = sections[nearestIdx]
    if (nearest) setActiveSection(nearest.id)
  }, [scrollerRef, sections, applyRailVisual])

  const remeasure = useCallback(() => {
    const measured = measureRailGeometry(railRef.current, sections, buttonMapRef.current)
    geometryRef.current = measured
    setGeometry((prev) => (sameGeometry(prev, measured) ? prev : measured))
    applyRailVisual(progressRef.current, measured)
  }, [sections, applyRailVisual])

  const layoutKey = `${roomId}:${lang}:${active ? '1' : '0'}`
  const lastLayoutKeyRef = useRef<string>('')

  useLayoutEffect(() => {
    lastLayoutKeyRef.current = layoutKey
    remeasure()
  }, [remeasure, layoutKey])

  useEffect(() => {
    const rail = railRef.current
    let observer: ResizeObserver | null = null

    if (typeof ResizeObserver !== 'undefined' && rail) {
      observer = new ResizeObserver(remeasure)
      observer.observe(rail)
      for (const sec of sections) {
        const btn = buttonMapRef.current.get(sec.id)
        if (btn) observer.observe(btn)
      }
    }

    const handleResize = () => {
      remeasure()
      syncRailFromScroll()
    }

    window.addEventListener('resize', handleResize)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', handleResize)
    }
  }, [sections, remeasure, syncRailFromScroll])

  const resetKey = `${roomId}:${active ? '1' : '0'}`

  useEffect(() => {
    if (resetKey.endsWith(':1')) {
      pinRef.current = null
      applyRailVisual(0)
      return
    }
    const timer = window.setTimeout(() => {
      pinRef.current = null
      setActiveSection(firstId)
      applyRailVisual(0)
    }, 420)
    return () => window.clearTimeout(timer)
  }, [resetKey, firstId, applyRailVisual])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return

    const clearPin = () => {
      pinRef.current = null
    }
    const onScroll = () => {
      if (scrollRafRef.current) return
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = 0
        syncRailFromScroll()
      })
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (active && isScrollKey(event)) clearPin()
    }

    scroller.addEventListener('scroll', onScroll, { passive: true })
    scroller.addEventListener('wheel', clearPin, { passive: true })
    scroller.addEventListener('touchstart', clearPin, { passive: true })
    scroller.addEventListener('pointerdown', clearPin, { passive: true })
    window.addEventListener('keydown', onKeyDown)

    return () => {
      scroller.removeEventListener('scroll', onScroll)
      scroller.removeEventListener('wheel', clearPin)
      scroller.removeEventListener('touchstart', clearPin)
      scroller.removeEventListener('pointerdown', clearPin)
      window.removeEventListener('keydown', onKeyDown)
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current)
        scrollRafRef.current = 0
      }
    }
  }, [scrollerRef, active, syncRailFromScroll])

  const setButtonRef = useCallback(
    (id: CaseSectionId) => (el: HTMLButtonElement | null) => {
      if (el) buttonMapRef.current.set(id, el)
      else buttonMapRef.current.delete(id)
    },
    [],
  )

  const jumpToSection = useCallback(
    (secId: CaseSectionId) => {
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
      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      scroller.scrollTo({
        top: Math.max(0, relTop - 28),
        behavior: reduced ? 'auto' : 'smooth',
      })
    },
    [scrollerRef, sections, applyRailVisual],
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
