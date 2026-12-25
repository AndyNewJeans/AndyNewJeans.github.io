import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { CaseSectionId, CaseSectionSpec, Lang, ProjectRoomId } from '@/domain'
import { prefersReducedMotion } from '@/platform'
import { ROOM_EXIT_HOLD_MS } from '../../../roomMotion'
import { observeRail } from './observeRail'
import {
  computeScrollProgress,
  interpolateCenter,
  measureRailGeometry,
  measureSectionStops,
  sameGeometry,
  sameStopsCache,
  type RailGeometry,
} from './railGeometry'

export interface CaseStudyRailProps {
  readonly scrollerRef: RefObject<HTMLDivElement | null>
  readonly sections: readonly CaseSectionSpec[]
  readonly active: boolean
  readonly lang: Lang
  readonly projectId: ProjectRoomId
}

interface RailView {
  readonly scroller: HTMLElement
  readonly rail: HTMLElement
  readonly fill: SVGLineElement
  readonly runner: HTMLElement
  readonly sections: readonly CaseSectionSpec[]
  readonly select: (id: CaseSectionId) => void
  readonly resize: (geometry: RailGeometry) => void
}

// One activation owns the measurements and the jump in flight. React renders
// the track and current label. Only paint() writes the moving parts.
function connectRail({ scroller, rail, fill, runner, sections, select, resize }: RailView) {
  const buttons = Array.from(rail.querySelectorAll('button'))
  let geometry = measureRailGeometry(rail, buttons)
  let cache = measureSectionStops(scroller, sections)
  let progress = 0
  let pinnedUntil = 0

  function paint(position: number) {
    progress = position
    const y = interpolateCenter(geometry.centers, progress).toFixed(2)
    fill.setAttribute('y2', y)
    runner.style.transform = `translate3d(0, ${y}px, 0)`
  }

  function scroll() {
    const top = scroller.scrollTop
    paint(computeScrollProgress(top, cache.maxScroll, cache.stops))
    if (performance.now() < pinnedUntil) return
    pinnedUntil = 0
    const nearest = top >= cache.maxScroll - 24
      ? sections.length - 1
      : sections[0]?.id === 'overview' ? Math.round(progress) : Math.floor(progress + .12)
    const section = sections[nearest]
    if (section) select(section.id)
  }

  function measure(contentChanged: boolean) {
    const next = measureRailGeometry(rail, buttons)
    if (!sameGeometry(geometry, next)) resize(next)
    geometry = next
    const previous = cache
    cache = measureSectionStops(scroller, sections)
    // A button-only resize can move the runner without interrupting a jump.
    if (!contentChanged && performance.now() < pinnedUntil && sameStopsCache(previous, cache)) {
      paint(progress)
      return
    }
    pinnedUntil = 0
    scroll()
  }

  function jump(index: number) {
    const section = sections[index]
    if (!section) return
    const target = scroller.querySelector<HTMLElement>(`[data-sec="${section.id}"]`)
    if (!target) return
    pinnedUntil = performance.now() + 900
    select(section.id)
    paint(index)
    const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
    scroller.scrollTo({ top: Math.max(0, top - 28), behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }

  resize(geometry)
  scroll()
  const disconnect = observeRail({
    scroller, rail, buttons, measure, scroll,
    cancelJump: () => { pinnedUntil = 0 },
  })
  return {
    jump,
    disconnect,
    refresh: () => measure(true),
    reset() {
      select(sections[0]?.id ?? 'overview')
      paint(0)
    },
  }
}

export function useCaseStudyRail({ active, sections, scrollerRef, projectId, lang }: CaseStudyRailProps) {
  const [activeSection, setActiveSection] = useState<CaseSectionId>(sections[0]?.id ?? 'overview')
  const [geometry, setGeometry] = useState<RailGeometry>({ startY: 0, endY: 0, height: 1, centers: [] })
  const railRef = useRef<HTMLElement>(null)
  const fillLineRef = useRef<SVGLineElement>(null)
  const runnerRef = useRef<HTMLSpanElement>(null)
  const session = useRef<ReturnType<typeof connectRail> | null>(null)

  // The text can reflow while the outer dimensions stay the same.
  const previous = useRef({ projectId, lang })
  useLayoutEffect(() => {
    if (active && (previous.current.projectId !== projectId || previous.current.lang !== lang)) {
      session.current?.refresh()
    }
    previous.current = { projectId, lang }
  }, [active, projectId, lang])

  // RoomShell resets scroll before this effect. Disconnect on exit but retain
  // the last visible position until the outgoing slide is out of view.
  useEffect(() => {
    if (!active) {
      if (!session.current) return
      const timer = window.setTimeout(() => {
        session.current?.reset()
        session.current = null
      }, ROOM_EXIT_HOLD_MS)
      return () => window.clearTimeout(timer)
    }
    const scroller = scrollerRef.current
    if (!scroller) return
    session.current = connectRail({
      scroller, rail: railRef.current!, fill: fillLineRef.current!, runner: runnerRef.current!,
      sections, select: setActiveSection, resize: setGeometry,
    })
    return session.current.disconnect
  }, [active, sections, scrollerRef])

  function jumpToSection(index: number) {
    if (active) session.current?.jump(index)
  }

  return { activeSection, geometry, railRef, fillLineRef, runnerRef, jumpToSection }
}
