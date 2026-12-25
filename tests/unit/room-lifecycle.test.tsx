import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef, type RefObject } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CASE_SECTIONS,
  PROJECT_ROOM_IDS,
  getRoom,
  t,
  type ProjectRoomId,
  type Lang,
  type RoomId,
} from '@/domain'
import { RoomShell } from '@/features/rooms'
import { CaseStudyRoom } from '@/features/rooms/case-study/CaseStudyRoom'
import { CaseStudyRail } from '@/features/rooms/case-study/rail/CaseStudyRail'
import { ROOM_EXIT_HOLD_MS } from '@/features/roomMotion'
import { useScrollReveal } from '@/features/rooms/case-study/useScrollReveal'

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []

  readonly callback: ResizeObserverCallback
  readonly observed = new Set<Element>()
  disconnected = false

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    FakeResizeObserver.instances.push(this)
  }

  observe(target: Element) {
    this.observed.add(target)
  }

  unobserve(target: Element) {
    this.observed.delete(target)
  }

  disconnect() {
    this.disconnected = true
    this.observed.clear()
  }

  trigger(targets: Element[] = []) {
    const entries = targets.map(
      (target) => ({ target }) as unknown as ResizeObserverEntry,
    )
    this.callback(entries, this as unknown as ResizeObserver)
  }

  static activeInstances() {
    return FakeResizeObserver.instances.filter((inst) => !inst.disconnected)
  }

  static reset() {
    FakeResizeObserver.instances = []
  }
}

function makeRect(top: number, height: number): DOMRect {
  return {
    x: 0,
    y: top,
    top,
    left: 0,
    width: 300,
    height,
    bottom: top + height,
    right: 300,
    toJSON: () => ({}),
  } as DOMRect
}

function trackEventListeners(target: EventTarget) {
  const counts = new Map<string, number>()
  const origAdd = target.addEventListener.bind(target)
  const origRemove = target.removeEventListener.bind(target)

  const addSpy = vi
    .spyOn(target, 'addEventListener')
    .mockImplementation((type, listener, options) => {
      counts.set(type, (counts.get(type) ?? 0) + 1)
      origAdd(type, listener, options)
    })

  const removeSpy = vi
    .spyOn(target, 'removeEventListener')
    .mockImplementation((type, listener, options) => {
      counts.set(type, Math.max(0, (counts.get(type) ?? 0) - 1))
      origRemove(type, listener, options)
    })

  return {
    count(type: string) {
      return counts.get(type) ?? 0
    },
    total() {
      let sum = 0
      for (const n of counts.values()) sum += n
      return sum
    },
    addSpy,
    removeSpy,
  }
}

function createRafController() {
  let nextId = 1
  const queue = new Map<number, FrameRequestCallback>()
  const requestSpy = vi
    .spyOn(window, 'requestAnimationFrame')
    .mockImplementation((cb: FrameRequestCallback) => {
      const id = nextId++
      queue.set(id, cb)
      return id
    })
  const cancelSpy = vi
    .spyOn(window, 'cancelAnimationFrame')
    .mockImplementation((id: number) => {
      queue.delete(id)
    })

  return {
    requestSpy,
    cancelSpy,
    pendingCount: () => queue.size,
    flushAll(timestamp = 16) {
      const entries = Array.from(queue.entries())
      queue.clear()
      for (const [, cb] of entries) {
        cb(timestamp)
      }
    },
  }
}

afterEach(() => {
  cleanup()
  FakeResizeObserver.reset()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function RailFixture({ active = true, lang = 'en', projectId = 'agents' }: {
  active?: boolean
  lang?: Lang
  projectId?: ProjectRoomId
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  return (
    <div ref={scrollerRef} data-testid="scroller">
      <CaseStudyRail
        projectId={projectId}
        lang={lang}
        sections={CASE_SECTIONS}
        active={active}
        scrollerRef={scrollerRef}
      />
      <article className="case-story">
        <div className="project-frame" />
        {CASE_SECTIONS.map(section => <div key={section.id} data-sec={section.id} />)}
      </article>
    </div>
  )
}

function renderRail() {
  const { container, rerender } = render(<RailFixture />)
  const scroller = screen.getByTestId('scroller')
  scroller.scrollTo = vi.fn()
  const railEl = screen.getByRole('navigation')
  const [overviewBtn, problemBtn, detailsBtn] = screen.getAllByRole('button')
  if (!overviewBtn || !problemBtn || !detailsBtn) throw new Error('Missing rail controls')
  return {
    rerender, scroller, railEl, overviewBtn, problemBtn, detailsBtn,
    fillLine: railEl.querySelector<SVGLineElement>('.rail-fill')!,
    runner: railEl.querySelector<HTMLElement>('.rail-runner')!,
    demoFrame: container.querySelector<HTMLElement>('.project-frame')!,
    overviewSec: container.querySelector<HTMLElement>('[data-sec="overview"]')!,
    problemSec: container.querySelector<HTMLElement>('[data-sec="problem"]')!,
    detailsSec: container.querySelector<HTMLElement>('[data-sec="details"]')!,
  }
}

describe('Case study rail', () => {
  it('lets scrolling take over a section jump after wheel, touch, pointer or scroll-key input', () => {
    const raf = createRafController()
    const { scroller, problemBtn, overviewBtn } = renderRail()
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 1600 })
    fireEvent.resize(window)
    const scroll = () => act(() => {
      fireEvent.scroll(scroller)
      raf.flushAll()
    })

    const interruptions = [
      () => fireEvent.wheel(scroller),
      () => fireEvent.touchStart(scroller),
      () => fireEvent.pointerDown(scroller),
      ...['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].map(
        key => () => fireEvent.keyDown(window, { key }),
      ),
    ]
    for (const interrupt of interruptions) {
      fireEvent.click(problemBtn)
      scroll()
      expect(problemBtn.getAttribute('aria-current')).toBe('location')
      interrupt()
      scroll()
      expect(overviewBtn.getAttribute('aria-current')).toBe('location')
    }
  })

  it('attaches zero ResizeObservers and zero window/scroller listeners while inactive', () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const windowListeners = trackEventListeners(window)
    const project = getRoom('agents')

    let scrollerEl: HTMLDivElement | null = null
    let scrollerListeners: ReturnType<typeof trackEventListeners> | null = null

    function InactiveHarness() {
      const scrollerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={(el) => {
            scrollerRef.current = el
            if (el && !scrollerEl) {
              scrollerEl = el
              scrollerListeners = trackEventListeners(el)
            }
          }}
          className="room-scroll"
        >
          <CaseStudyRoom
            project={project}
            active={false}
            settled={false}
            lang="en"
            scrollerRef={scrollerRef}
            onSelectRoom={vi.fn()}
          />
        </div>
      )
    }

    render(<InactiveHarness />)

    expect(FakeResizeObserver.instances).toHaveLength(0)
    expect(windowListeners.count('resize')).toBe(0)
    expect(windowListeners.count('keydown')).toBe(0)
    expect(scrollerListeners).not.toBeNull()
    expect(scrollerListeners!.count('scroll')).toBe(0)
    expect(scrollerListeners!.count('wheel')).toBe(0)
    expect(scrollerListeners!.count('touchstart')).toBe(0)
    expect(scrollerListeners!.count('pointerdown')).toBe(0)
  })

  it('does not multiply listeners or ResizeObservers across repeated enter/exit cycles and observes content wrappers', () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const windowListeners = trackEventListeners(window)
    const project = getRoom('agents')

    let scrollerListeners: ReturnType<typeof trackEventListeners> | null = null
    let scrollerNode: HTMLDivElement | null = null

    function ToggleHarness({ active }: { readonly active: boolean }) {
      const scrollerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={(el) => {
            scrollerRef.current = el
            if (el && !scrollerNode) {
              scrollerNode = el
              scrollerListeners = trackEventListeners(el)
            }
          }}
          className="room-scroll"
        >
          <CaseStudyRoom
            project={project}
            active={active}
            settled={active}
            lang="en"
            scrollerRef={scrollerRef}
            onSelectRoom={vi.fn()}
          />
        </div>
      )
    }

    const { rerender, container } = render(<ToggleHarness active={false} />)
    expect(FakeResizeObserver.activeInstances()).toHaveLength(0)

    for (let cycle = 0; cycle < 3; cycle++) {
      rerender(<ToggleHarness active />)

      expect(FakeResizeObserver.activeInstances()).toHaveLength(1)
      expect(windowListeners.count('resize')).toBe(1)
      expect(windowListeners.count('keydown')).toBe(1)
      expect(scrollerListeners!.count('scroll')).toBe(1)
      expect(scrollerListeners!.count('wheel')).toBe(1)
      expect(scrollerListeners!.count('touchstart')).toBe(1)
      expect(scrollerListeners!.count('pointerdown')).toBe(1)

      const observer = FakeResizeObserver.activeInstances()[0]!
      const rail = container.querySelector('.case-rail')!
      const story = container.querySelector('.case-story')!
      const frame = container.querySelector('.project-frame')!
      expect(observer.observed.has(rail)).toBe(true)
      expect(observer.observed.has(scrollerNode!)).toBe(true)
      expect(observer.observed.has(story)).toBe(true)
      expect(observer.observed.has(frame)).toBe(true)

      rerender(<ToggleHarness active={false} />)

      expect(FakeResizeObserver.activeInstances()).toHaveLength(0)
      expect(windowListeners.count('resize')).toBe(0)
      expect(windowListeners.count('keydown')).toBe(0)
      expect(scrollerListeners!.count('scroll')).toBe(0)
      expect(scrollerListeners!.count('wheel')).toBe(0)
      expect(scrollerListeners!.count('touchstart')).toBe(0)
      expect(scrollerListeners!.count('pointerdown')).toBe(0)
    }
  })

  it('uses cached stops on scroll with zero getBoundingClientRect/querySelector calls and one scrollTop read per frame', () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const raf = createRafController()

    let currentScrollTop = 0
    let scrollTopReads = 0
    const {
      scroller, railEl, overviewBtn, problemBtn, detailsBtn,
      overviewSec, problemSec, detailsSec, fillLine, runner,
    } = renderRail()

    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 })
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 1600 })
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => {
        scrollTopReads++
        return currentScrollTop
      },
      set: (v: number) => {
        currentScrollTop = v
      },
    })

    const scrollerRectSpy = vi
      .spyOn(scroller, 'getBoundingClientRect')
      .mockImplementation(() => makeRect(0, 600))
    const railRectSpy = vi
      .spyOn(railEl, 'getBoundingClientRect')
      .mockImplementation(() => makeRect(0, 120))
    vi.spyOn(overviewBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(10, 20))
    vi.spyOn(problemBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(50, 20))
    vi.spyOn(detailsBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(90, 20))
    vi.spyOn(overviewSec, 'getBoundingClientRect').mockImplementation(() =>
      makeRect(0 - currentScrollTop, 600),
    )
    const problemRectSpy = vi
      .spyOn(problemSec, 'getBoundingClientRect')
      .mockImplementation(() => makeRect(704 - currentScrollTop, 500))
    const detailsRectSpy = vi
      .spyOn(detailsSec, 'getBoundingClientRect')
      .mockImplementation(() => makeRect(1104 - currentScrollTop, 500))

    // Trigger initial invalidation with mocked geometry so stops cache is populated:
    // anchorOffset = min(240, 600 * 0.34) = 204
    // stops = [0, 500, 900], maxScroll = 1000, centers = [20, 60, 100]
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })

    const querySelectorSpy = vi.spyOn(scroller, 'querySelector')
    const setAttrSpy = vi.spyOn(fillLine, 'setAttribute')

    scrollerRectSpy.mockClear()
    railRectSpy.mockClear()
    problemRectSpy.mockClear()
    detailsRectSpy.mockClear()
    querySelectorSpy.mockClear()
    setAttrSpy.mockClear()
    scrollTopReads = 0

    // Scroll to the midpoint of problem stop (scrollTop = 500 -> progress = 1 -> center = 60px)
    currentScrollTop = 500
    act(() => {
      fireEvent.scroll(scroller)
      fireEvent.scroll(scroller) // coalesced into one rAF
      raf.flushAll()
    })

    expect(scrollerRectSpy).not.toHaveBeenCalled()
    expect(railRectSpy).not.toHaveBeenCalled()
    expect(problemRectSpy).not.toHaveBeenCalled()
    expect(detailsRectSpy).not.toHaveBeenCalled()
    expect(querySelectorSpy).not.toHaveBeenCalled()
    expect(scrollTopReads).toBe(1)
    expect(setAttrSpy).toHaveBeenCalledTimes(1)
    expect(setAttrSpy).toHaveBeenCalledWith('y2', '60.00')
    expect(runner.style.transform).toBe('translate3d(0, 60.00px, 0)')
    expect(problemBtn.getAttribute('aria-current')).toBe('location')

    // Scroll near bottom (scrollTop = 990 >= maxScroll - 14 -> progress = 2 -> center = 100px)
    scrollTopReads = 0
    setAttrSpy.mockClear()
    currentScrollTop = 990
    act(() => {
      fireEvent.scroll(scroller)
      raf.flushAll()
    })

    expect(scrollerRectSpy).not.toHaveBeenCalled()
    expect(problemRectSpy).not.toHaveBeenCalled()
    expect(detailsRectSpy).not.toHaveBeenCalled()
    expect(querySelectorSpy).not.toHaveBeenCalled()
    expect(scrollTopReads).toBe(1)
    expect(setAttrSpy).toHaveBeenCalledTimes(1)
    expect(setAttrSpy).toHaveBeenCalledWith('y2', '100.00')
    expect(runner.style.transform).toBe('translate3d(0, 100.00px, 0)')
    expect(detailsBtn.getAttribute('aria-current')).toBe('location')
  })

  it('invalidates cached stops and clears stale jump pins on content resize, language switch, window resize, and fonts.ready', async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)

    let resolveFonts!: () => void
    const fontsPromise = new Promise<void>((resolve) => {
      resolveFonts = resolve
    })
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { ready: fontsPromise },
    })

    let currentScrollTop = 0
    let scrollHeight = 1600
    let problemTop = 704 // stop = 500
    let detailsTop = 1104 // stop = 900

    const {
      rerender, scroller, railEl, overviewBtn, problemBtn, detailsBtn,
      overviewSec, problemSec, detailsSec, demoFrame, fillLine, runner,
    } = renderRail()

    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 })
    Object.defineProperty(scroller, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeight,
    })
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => currentScrollTop,
      set: (v: number) => {
        currentScrollTop = v
      },
    })

    vi.spyOn(scroller, 'getBoundingClientRect').mockImplementation(() => makeRect(0, 600))
    vi.spyOn(railEl, 'getBoundingClientRect').mockImplementation(() => makeRect(0, 120))
    vi.spyOn(overviewBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(10, 20))
    vi.spyOn(problemBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(50, 20))
    vi.spyOn(detailsBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(90, 20))
    vi.spyOn(overviewSec, 'getBoundingClientRect').mockImplementation(() =>
      makeRect(0 - currentScrollTop, 600),
    )
    vi.spyOn(problemSec, 'getBoundingClientRect').mockImplementation(() =>
      makeRect(problemTop - currentScrollTop, 500),
    )
    vi.spyOn(detailsSec, 'getBoundingClientRect').mockImplementation(() =>
      makeRect(detailsTop - currentScrollTop, 500),
    )

    act(() => {
      window.dispatchEvent(new Event('resize'))
    })

    // Jump to 'details' -> pins activeSection='details', visual jumps to 100px, scrolls to details.
    fireEvent.click(detailsBtn)
    expect(detailsBtn.getAttribute('aria-current')).toBe('location')
    expect(fillLine.getAttribute('y2')).toBe('100.00')
    expect(scroller.scrollTo).toHaveBeenCalledWith({
      top: 1104 - 28,
      behavior: 'smooth',
    })

    // Rail-only button resize while stops are unchanged keeps active jump pin intact.
    const observer = FakeResizeObserver.activeInstances()[0]!
    act(() => {
      observer.trigger([detailsBtn])
    })
    expect(detailsBtn.getAttribute('aria-current')).toBe('location')

    // Demo expands (+500px), pushing problem down to stop=1000 and details down to stop=1400.
    // Current scrollTop=0 is at 'overview'; ResizeObserver on .project-frame clears stale pin
    // so visible progress and activeSection stay strictly consistent.
    scrollHeight = 2200
    problemTop = 1204
    detailsTop = 1604
    currentScrollTop = 0
    act(() => {
      observer.trigger([demoFrame])
    })

    expect(overviewBtn.getAttribute('aria-current')).toBe('location')
    expect(fillLine.getAttribute('y2')).toBe('20.00')
    expect(runner.style.transform).toBe('translate3d(0, 20.00px, 0)')

    // Jump to 'details' again, then switch language 'en' -> 'zh' with shorter zh layout where
    // scrollTop=600 now lands directly on 'problem' (stop = 600).
    fireEvent.click(detailsBtn)
    expect(detailsBtn.getAttribute('aria-current')).toBe('location')

    scrollHeight = 1800
    problemTop = 804 // stop = 600
    detailsTop = 1204 // stop = 1000
    currentScrollTop = 600
    rerender(<RailFixture lang="zh" />)

    expect(problemBtn.getAttribute('aria-current')).toBe('location')
    expect(fillLine.getAttribute('y2')).toBe('60.00')
    expect(runner.style.transform).toBe('translate3d(0, 60.00px, 0)')

    // Fonts finish loading and shift layout so scrollTop=600 now lands at 'details' (stop = 600).
    scrollHeight = 1400
    problemTop = 504 // stop = 300
    detailsTop = 804 // stop = 600
    await act(async () => {
      resolveFonts()
      await fontsPromise
    })

    expect(detailsBtn.getAttribute('aria-current')).toBe('location')
    expect(fillLine.getAttribute('y2')).toBe('100.00')

    // Switching roomId while active re-measures stops, clears stale pins, and keeps observer count at 1.
    fireEvent.click(problemBtn)
    expect(problemBtn.getAttribute('aria-current')).toBe('location')

    scrollHeight = 1600
    problemTop = 904 // stop = 700
    detailsTop = 1204 // stop = 1000
    currentScrollTop = 0
    rerender(<RailFixture lang="zh" projectId="operations" />)

    expect(overviewBtn.getAttribute('aria-current')).toBe('location')
    expect(fillLine.getAttribute('y2')).toBe('20.00')
    expect(FakeResizeObserver.activeInstances()).toHaveLength(1)
  })

  it('cancels pending scroll rAF and pins on exit, holds outgoing visuals for 400ms, and clears exit timer on early re-entry', () => {
    vi.useFakeTimers()
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const raf = createRafController()

    let currentScrollTop = 0
    const {
      rerender, scroller, railEl, overviewBtn, problemBtn, detailsBtn, fillLine,
    } = renderRail()

    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 })
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 1600 })
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => currentScrollTop,
      set: (v: number) => {
        currentScrollTop = v
      },
    })
    vi.spyOn(scroller, 'getBoundingClientRect').mockImplementation(() => makeRect(0, 600))
    vi.spyOn(railEl, 'getBoundingClientRect').mockImplementation(() => makeRect(0, 120))
    vi.spyOn(overviewBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(10, 20))
    vi.spyOn(problemBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(50, 20))
    vi.spyOn(detailsBtn, 'getBoundingClientRect').mockImplementation(() => makeRect(90, 20))

    act(() => {
      window.dispatchEvent(new Event('resize'))
    })

    // Pin to 'details' and queue an un-flushed scroll rAF.
    act(() => {
      fireEvent.click(detailsBtn)
      fireEvent.scroll(scroller)
    })
    expect(raf.pendingCount()).toBe(1)

    // Leaving immediately cancels rAF and clears pin while preserving outgoing visual for 400ms.
    rerender(<RailFixture active={false} />)
    expect(raf.cancelSpy).toHaveBeenCalledTimes(1)
    expect(raf.pendingCount()).toBe(0)
    expect(detailsBtn.getAttribute('aria-current')).toBe('location')

    act(() => {
      vi.advanceTimersByTime(ROOM_EXIT_HOLD_MS - 1)
    })
    expect(detailsBtn.getAttribute('aria-current')).toBe('location')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(overviewBtn.getAttribute('aria-current')).toBe('location')
    expect(fillLine.getAttribute('y2')).toBe('20.00')

    // Re-enter, jump to 'details', exit, and re-enter BEFORE 400ms to confirm stale exit timer is cancelled.
    rerender(<RailFixture active />)
    fireEvent.click(detailsBtn)
    rerender(<RailFixture active={false} />)

    act(() => {
      vi.advanceTimersByTime(200)
    })
    rerender(<RailFixture active />)
    fireEvent.click(problemBtn)
    expect(problemBtn.getAttribute('aria-current')).toBe('location')

    // Advancing past the original 400ms window must NOT clobber the active room state.
    act(() => {
      vi.advanceTimersByTime(ROOM_EXIT_HOLD_MS)
    })
    expect(problemBtn.getAttribute('aria-current')).toBe('location')
  })

  it('aligns useScrollReveal exit reset timer to 400ms and clears timers on early re-entry or unmount', () => {
    vi.useFakeTimers()
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout')

    // Force reduced-motion branch so nodes receive `.in` immediately when settled.
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('prefers-reduced-motion'),
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(),
          onchange: null,
        }) as unknown as MediaQueryList,
    )

    function RevealProbe({
      active,
      settled,
    }: {
      readonly active: boolean
      readonly settled: boolean
    }) {
      const scrollerRef: RefObject<HTMLDivElement | null> = useRef<HTMLDivElement | null>(
        null,
      )
      useScrollReveal(scrollerRef, { active, settled })
      return (
        <div ref={scrollerRef}>
          <p data-rise="" data-testid="rise-node">
            Reveal block
          </p>
        </div>
      )
    }

    // Initial inactive mount with no revealed nodes schedules zero timers.
    const { rerender, unmount } = render(<RevealProbe active={false} settled={false} />)
    expect(setTimeoutSpy).not.toHaveBeenCalled()

    // Activate & settle -> `.in` applied.
    rerender(<RevealProbe active settled />)
    const node = screen.getByTestId('rise-node')
    expect(node.classList.contains('in')).toBe(true)

    // Exit -> stays `.in` during 400ms slide-out hold, removed at exactly 400ms.
    rerender(<RevealProbe active={false} settled={false} />)
    act(() => {
      vi.advanceTimersByTime(ROOM_EXIT_HOLD_MS - 1)
    })
    expect(node.classList.contains('in')).toBe(true)

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(node.classList.contains('in')).toBe(false)

    // Re-enter -> exit -> re-enter early before 400ms cancels exit reset timer.
    rerender(<RevealProbe active settled />)
    expect(node.classList.contains('in')).toBe(true)

    rerender(<RevealProbe active={false} settled={false} />)
    act(() => {
      vi.advanceTimersByTime(200)
    })
    rerender(<RevealProbe active settled={false} />)
    act(() => {
      vi.advanceTimersByTime(ROOM_EXIT_HOLD_MS)
    })
    expect(node.classList.contains('in')).toBe(true)

    // Exit then unmount cancels timer with zero stray callbacks.
    rerender(<RevealProbe active={false} settled={false} />)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('RoomShell typed content dispatch & lifecycle semantics (C1 + C2)', () => {
  it('supplies typed content to about, stack, and all project rooms in en and zh', () => {
    const aboutDef = getRoom('about')
    const stackDef = getRoom('stack')

    for (const lang of ['en', 'zh'] as const) {
      const { unmount: unmountAbout } = render(
        <RoomShell room={aboutDef} active settled lang={lang} onSelectRoom={vi.fn()} />,
      )
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
        t(aboutDef.content.headline, lang),
      )
      expect(screen.getByText(t(aboutDef.content.role, lang))).toBeTruthy()
      unmountAbout()

      const { unmount: unmountStack } = render(
        <RoomShell room={stackDef} active settled lang={lang} onSelectRoom={vi.fn()} />,
      )
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
        t(stackDef.content.title, lang),
      )
      expect(screen.getByText(t(stackDef.content.line, lang))).toBeTruthy()
      for (const category of stackDef.content.categories) {
        expect(
          screen.getByRole('button', { name: t(category.title, lang) }),
        ).toBeTruthy()
      }
      unmountStack()

      for (const projectId of PROJECT_ROOM_IDS) {
        const projectDef = getRoom(projectId)
        const { unmount: unmountProject } = render(
          <RoomShell
            room={projectDef}
            active
            settled
            lang={lang}
            onSelectRoom={vi.fn()}
          />,
        )
        expect(screen.getByText(t(projectDef.content.tagline, lang))).toBeTruthy()
        if (projectDef.id !== 'agents') {
          expect(screen.getByRole('heading', { name: t(projectDef.label, lang), level: 1 })).toBeTruthy()
          expect(screen.getByText(t(projectDef.content.thesis, lang))).toBeTruthy()
        } else {
          expect(screen.getByText(t(projectDef.content.problem, lang))).toBeTruthy()
          expect(screen.getByText(t(projectDef.content.solution, lang))).toBeTruthy()
        }
        unmountProject()
      }
    }
  })

  it('resets scrollTop to 0 on entering a room and preserves project demo opened state on return', () => {
    const onSelectRoom = vi.fn<(room: RoomId) => void>()
    const { container, rerender } = render(
      <RoomShell
        room={getRoom('agents')}
        active={false}
        settled={false}
        lang="en"
        onSelectRoom={onSelectRoom}
      />,
    )

    expect(container.querySelector('.room-scroll')).toBeNull()
    expect(container.querySelector('.project-frame')).toBeNull()

    rerender(
      <RoomShell room={getRoom('agents')} active settled lang="en" onSelectRoom={onSelectRoom} />,
    )
    const scroller = container.querySelector<HTMLDivElement>('.room-scroll')!
    expect(scroller.scrollTop).toBe(0)
    expect(container.querySelector('.project-frame')?.childElementCount).toBeGreaterThan(0)

    // User scrolls down, leaves room -> demo stays mounted for outgoing slide & return.
    scroller.scrollTop = 480
    rerender(
      <RoomShell
        room={getRoom('agents')}
        active={false}
        settled={false}
        lang="en"
        onSelectRoom={onSelectRoom}
      />,
    )
    expect(container.querySelector('.project-frame')?.childElementCount).toBeGreaterThan(0)

    // Re-enter room -> scrollTop resets to 0 while demo remains mounted.
    rerender(
      <RoomShell room={getRoom('agents')} active settled lang="en" onSelectRoom={onSelectRoom} />,
    )
    expect(scroller.scrollTop).toBe(0)
    expect(container.querySelector('.project-frame')?.childElementCount).toBeGreaterThan(0)
  })
})
