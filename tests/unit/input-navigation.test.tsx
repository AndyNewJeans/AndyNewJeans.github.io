import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ROOM_IDS, type RoomId } from '@/domain'
import {
  BASIN_RADIUS_PX,
  DRAG_THRESHOLD_PX,
  WorldSimulation,
} from '@/engine'
import { WorldStage } from '@/features/world'
import { GlassPane } from '@/adapters/GlassPane'

vi.mock('@/adapters/GlassPane', () => ({ GlassPane: vi.fn(() => null) }))

function createMatchMediaController(initialReducedMotion = false) {
  let reducedMotion = initialReducedMotion
  const listeners = new Set<(event: MediaQueryListEvent) => void>()

  const matchMediaMock = vi.fn((query: string): MediaQueryList => {
    const isReducedQuery = query === '(prefers-reduced-motion: reduce)'
    return {
      get matches() {
        return isReducedQuery ? reducedMotion : false
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (isReducedQuery && typeof listener === 'function') {
          listeners.add(listener as (event: MediaQueryListEvent) => void)
        }
      },
      removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (isReducedQuery && typeof listener === 'function') {
          listeners.delete(listener as (event: MediaQueryListEvent) => void)
        }
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    } as MediaQueryList
  })

  vi.stubGlobal('matchMedia', matchMediaMock)

  return {
    setReducedMotion(next: boolean) {
      reducedMotion = next
      const event = { matches: next, media: '(prefers-reduced-motion: reduce)' } as MediaQueryListEvent
      for (const listener of Array.from(listeners)) {
        listener(event)
      }
    },
  }
}

function setViewportSize(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height })
}

function dispatchPointer(
  target: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'lostpointercapture',
  init: {
    pointerId?: number
    button?: number
    clientX?: number
    clientY?: number
    isPrimary?: boolean
  } = {},
) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: type !== 'lostpointercapture',
    pointerId: 1,
    isPrimary: true,
    ...init,
  })
  act(() => {
    target.dispatchEvent(event)
  })
}

function assertAllDraggingSynced(sim: WorldSimulation, expectedDraggingId: RoomId | null) {
  expect(sim.getDraggingId()).toBe(expectedDraggingId)
  const pane = sim.getPaneInput()
  for (const id of ROOM_IDS) {
    const expected = id === expectedDraggingId
    expect(sim.getBody(id).dragging).toBe(expected)
    const emitter = pane.cups.find((toy) => toy.id === id)
    expect(emitter?.dragging).toBe(expected)
  }
}

function createStageHarness() {
  const onSelectRoom = vi.fn<(room: RoomId) => void>()
  const onGoHome = vi.fn<() => void>()
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')
  const stage = (activeRoom: RoomId | null) => (
    <WorldStage
      lang="en"
      resolvedTheme="light"
      activeRoom={activeRoom}
      onSelectRoom={onSelectRoom}
      onGoHome={onGoHome}
    />
  )
  return {
    onSelectRoom,
    onGoHome,
    getLatestPaneProps: () => vi.mocked(GlassPane).mock.calls.at(-1)?.[0],
    getHeadingFocusCount: (id: RoomId) => focus.mock.contexts.filter(target =>
      target instanceof HTMLElement && target.tagName === 'H1' &&
      target.closest('section.room')?.getAttribute('data-room-id') === id,
    ).length,
    renderStage: (room: RoomId | null) => render(stage(room)),
    rerenderStage: (rerender: ReturnType<typeof render>['rerender'], room: RoomId | null) =>
      rerender(stage(room)),
  }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  setViewportSize(1280, 800)
})

describe('A1 · WorldSimulation single gesture owner and pointer wake discipline', () => {
  it('reproduces audit A1 dual-pointer interleaving cleanly when releasing about then stack', () => {
    const sim = new WorldSimulation(390, 844)
    const about = sim.getBody('about')
    const stack = sim.getBody('stack')

    expect(sim.pointerDown('about', 1, about.x, about.y)).toBe(true)
    assertAllDraggingSynced(sim, 'about')

    // Competing pointer is rejected without mutating existing drag or any dragging flag.
    expect(sim.pointerDown('stack', 2, stack.x, stack.y)).toBe(false)
    assertAllDraggingSynced(sim, 'about')

    // Competing pointer moves are ignored.
    expect(sim.pointerMove('stack', 2, stack.x + 30, stack.y + 30)).toBe(false)
    assertAllDraggingSynced(sim, 'about')

    expect(sim.pointerUp('about', 1)).toEqual({ kind: 'click', id: 'about' })
    assertAllDraggingSynced(sim, null)

    expect(sim.pointerUp('stack', 2)).toEqual({ kind: 'noop' })
    sim.step(0.016)

    expect(sim.getBodies().filter((body) => body.dragging)).toEqual([])
    assertAllDraggingSynced(sim, null)
  })

  it('reproduces audit A1 dual-pointer interleaving cleanly when releasing stack then about', () => {
    const sim = new WorldSimulation(390, 844)
    const about = sim.getBody('about')
    const stack = sim.getBody('stack')

    expect(sim.pointerDown('about', 1, about.x, about.y)).toBe(true)
    expect(sim.pointerDown('stack', 2, stack.x, stack.y)).toBe(false)
    assertAllDraggingSynced(sim, 'about')

    // Releasing the rejected second pointer leaves the original drag intact.
    expect(sim.pointerUp('stack', 2)).toEqual({ kind: 'noop' })
    assertAllDraggingSynced(sim, 'about')

    expect(sim.pointerUp('about', 1)).toEqual({ kind: 'click', id: 'about' })
    sim.step(0.016)

    expect(sim.getBodies().filter((body) => body.dragging)).toEqual([])
    assertAllDraggingSynced(sim, null)
  })

  it('synchronizes dragging across cancellation, navigation, taps and short or long pulls', () => {
    const sim = new WorldSimulation(1280, 800)
    const basinRect = { left: 16, top: 82, width: 1248, height: 694 }

    // 1. Idempotent cancelDrag with mismatch guard and velocity reset.
    const about = sim.getBody('about')
    expect(
      sim.pointerDown('about', 1, basinRect.left + about.x, basinRect.top + about.y),
    ).toBe(true)
    sim.pointerMove(
      'about',
      1,
      basinRect.left + about.x + 40,
      basinRect.top + about.y + 15,
    )
    assertAllDraggingSynced(sim, 'about')

    expect(sim.cancelDrag('stack', 1)).toBe(false)
    expect(sim.cancelDrag('about', 2)).toBe(false)
    assertAllDraggingSynced(sim, 'about')

    expect(sim.cancelDrag('about', 1)).toBe(true)
    assertAllDraggingSynced(sim, null)
    expect(sim.getBody('about').vx).toBe(0)
    expect(sim.getBody('about').vy).toBe(0)
    expect(sim.cancelDrag('about', 1)).toBe(false)
    expect(sim.pointerUp('about', 1)).toEqual({ kind: 'noop' })

    // 2. Navigation (setActiveRoom) clears active drag across the body and pane input.
    const ai = sim.getBody('agents')
    expect(sim.pointerDown('agents', 3, basinRect.left + ai.x, basinRect.top + ai.y)).toBe(
      true,
    )
    assertAllDraggingSynced(sim, 'agents')
    sim.setActiveRoom('stack')
    assertAllDraggingSynced(sim, null)
    expect(sim.pointerUp('agents', 3)).toEqual({ kind: 'noop' })

    // 3. Return home and verify tap and release behavior.
    sim.setActiveRoom(null)
    for (let i = 0; i < 180; i++) sim.step(1 / 60)

    const order = sim.getBody('operations')
    const sx = basinRect.left + order.x
    const sy = basinRect.top + order.y

    // Sub-threshold movement is a click.
    expect(sim.pointerDown('operations', 4, sx, sy)).toBe(true)
    sim.pointerMove('operations', 4, sx + DRAG_THRESHOLD_PX - 2, sy)
    expect(sim.pointerUp('operations', 4)).toEqual({
      kind: 'click',
      id: 'operations',
    })
    assertAllDraggingSynced(sim, null)

    for (const holdFrames of [2, 80]) {
      const { x, y } = order
      const px = basinRect.left + x
      expect(sim.pointerDown('operations', 5, px, sy)).toBe(true)
      sim.pointerMove('operations', 5, px + 80, sy)
      for (let frame = 0; frame < holdFrames; frame++) sim.step(1 / 60)
      expect(order.x).toBeGreaterThan(x)
      expect(order.y).toBe(y)
      expect(sim.pointerUp('operations', 5)).toEqual({ kind: 'placed', id: 'operations' })
      expect([order.vx, order.vy]).toEqual([0, 0])
      assertAllDraggingSynced(sim, null)
    }
  })

})

describe('A1 · WorldStage pointer capture, cancellation, docked press/release, and wake gating', () => {
  it('shows a desktop dock preview, discards it on navigation and hides it after rotating to compact mode', () => {
    setViewportSize(1280, 800)
    const { renderStage, rerenderStage } = createStageHarness()
    const { container, rerender } = renderStage('about')
    const preview = () => container.querySelector<HTMLElement>('.peek.on')
    const button = container.querySelector<HTMLButtonElement>('.toy-plotline button')!

    fireEvent.mouseOver(container.querySelector('.toy-about button')!)
    expect(preview()).toBeNull()
    fireEvent.mouseOver(button)
    expect(preview()?.textContent).toContain('Plotline')
    expect(preview()?.dataset.side).toBe('top')
    expect(preview()?.style.transform).toContain('translate3d(16.0px, 66.0px')
    fireEvent.mouseOut(button)
    expect(preview()).toBeNull()

    fireEvent.mouseOver(button)
    rerenderStage(rerender, 'agents')
    expect(container.querySelector('.peek')).toBeNull()
    fireEvent.mouseOver(button)
    expect(preview()?.dataset.side).toBe('left')

    setViewportSize(390, 844)
    fireEvent(window, new Event('resize'))
    expect(container.querySelector('.peek')).toBeNull()
    fireEvent.mouseOver(button)
    expect(preview()).toBeNull()
  })

  it('captures only accepted pointers and handles dual-touch, pointercancel, and lostpointercapture', () => {
    createMatchMediaController(false)
    const harness = createStageHarness()
    const { container } = harness.renderStage(null)

    const aboutItem = container.querySelector<HTMLDivElement>('.toy-about')!
    const stackItem = container.querySelector<HTMLDivElement>('.toy-stack')!
    const aboutBtn = aboutItem.querySelector<HTMLButtonElement>('button')!
    const stackBtn = stackItem.querySelector<HTMLButtonElement>('button')!

    const aboutSetCapture = vi.fn()
    const aboutReleaseCapture = vi.fn()
    const stackSetCapture = vi.fn()
    const stackReleaseCapture = vi.fn()
    aboutBtn.setPointerCapture = aboutSetCapture
    aboutBtn.releasePointerCapture = aboutReleaseCapture
    stackBtn.setPointerCapture = stackSetCapture
    stackBtn.releasePointerCapture = stackReleaseCapture

    // 1. Dual touch: first pointer accepted & captured; second pointer rejected & NEVER captured.
    dispatchPointer(aboutBtn, 'pointerdown', { pointerId: 1, button: 0, clientX: 100, clientY: 100 })
    expect(aboutSetCapture).toHaveBeenCalledTimes(1)
    expect(aboutSetCapture).toHaveBeenCalledWith(1)
    expect(aboutItem.classList.contains('is-dragging')).toBe(true)

    dispatchPointer(stackBtn, 'pointerdown', { pointerId: 2, button: 0, clientX: 200, clientY: 200 })
    expect(stackSetCapture).not.toHaveBeenCalled()
    expect(stackItem.classList.contains('is-dragging')).toBe(false)
    expect(aboutItem.classList.contains('is-dragging')).toBe(true)

    // Releasing the rejected pointer does not end the active drag or navigate.
    dispatchPointer(stackBtn, 'pointerup', { pointerId: 2, button: 0 })
    expect(aboutItem.classList.contains('is-dragging')).toBe(true)
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 2. lostpointercapture cancels active drag cleanly and is idempotent with subsequent pointerup.
    dispatchPointer(aboutBtn, 'lostpointercapture', { pointerId: 1 })
    expect(aboutItem.classList.contains('is-dragging')).toBe(false)
    expect(harness.onSelectRoom).not.toHaveBeenCalled()
    dispatchPointer(aboutBtn, 'pointerup', { pointerId: 1, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 3. pointercancel clears dragging, releases capture, and prevents phantom click.
    dispatchPointer(stackBtn, 'pointerdown', { pointerId: 3, button: 0, clientX: 200, clientY: 200 })
    expect(stackSetCapture).toHaveBeenCalledWith(3)
    expect(stackItem.classList.contains('is-dragging')).toBe(true)

    dispatchPointer(stackBtn, 'pointercancel', { pointerId: 3 })
    expect(stackReleaseCapture).toHaveBeenCalledWith(3)
    expect(stackItem.classList.contains('is-dragging')).toBe(false)
    dispatchPointer(stackBtn, 'lostpointercapture', { pointerId: 3 })
    dispatchPointer(stackBtn, 'pointerup', { pointerId: 3, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 4. Ordinary home drag beyond threshold moves the cup without navigating.
    dispatchPointer(aboutBtn, 'pointerdown', { pointerId: 4, button: 0, clientX: 120, clientY: 120 })
    dispatchPointer(aboutBtn, 'pointermove', { pointerId: 4, button: 0, clientX: 180, clientY: 140 })
    dispatchPointer(aboutBtn, 'pointerup', { pointerId: 4, button: 0, clientX: 180, clientY: 140 })
    expect(aboutReleaseCapture).toHaveBeenCalledWith(4)
    expect(aboutItem.classList.contains('is-dragging')).toBe(false)
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 5. Ordinary home click activates once and releases capture.
    dispatchPointer(aboutBtn, 'pointerdown', { pointerId: 5, button: 0, clientX: 120, clientY: 120 })
    dispatchPointer(aboutBtn, 'pointerup', { pointerId: 5, button: 0, clientX: 121, clientY: 120 })
    expect(aboutReleaseCapture).toHaveBeenCalledWith(5)
    expect(aboutItem.classList.contains('is-dragging')).toBe(false)
    expect(harness.onSelectRoom).toHaveBeenCalledTimes(1)
    expect(harness.onSelectRoom).toHaveBeenCalledWith('about')
  })

  it('releases pointer capture and cancels active drag cleanly on unmount', () => {
    createMatchMediaController(false)
    const harness = createStageHarness()
    const { container, unmount } = harness.renderStage(null)

    const aboutBtn = container.querySelector<HTMLButtonElement>('.toy-about button')!
    const setCapture = vi.fn()
    const releaseCapture = vi.fn()
    aboutBtn.setPointerCapture = setCapture
    aboutBtn.releasePointerCapture = releaseCapture

    const cup = harness.getLatestPaneProps()!.input.cups.find(t => t.id === 'about')!
    dispatchPointer(aboutBtn, 'pointerdown', { pointerId: 11, button: 0, clientX: 100, clientY: 100 })
    expect(setCapture).toHaveBeenCalledWith(11)
    expect(cup.dragging).toBe(true)

    unmount()
    expect(releaseCapture).toHaveBeenCalledWith(11)
    expect(cup.dragging).toBe(false)
  })

  it('cancels active drag and releases capture on navigation during drag without phantom activation', () => {
    createMatchMediaController(false)
    const harness = createStageHarness()
    const { container, rerender } = harness.renderStage(null)

    const aboutItem = container.querySelector<HTMLDivElement>('.toy-about')!
    const aboutBtn = aboutItem.querySelector<HTMLButtonElement>('button')!
    const setCapture = vi.fn()
    const releaseCapture = vi.fn()
    aboutBtn.setPointerCapture = setCapture
    aboutBtn.releasePointerCapture = releaseCapture

    dispatchPointer(aboutBtn, 'pointerdown', { pointerId: 7, button: 0, clientX: 100, clientY: 100 })
    expect(aboutItem.classList.contains('is-dragging')).toBe(true)
    expect(setCapture).toHaveBeenCalledWith(7)

    // External navigation (e.g., hash change or keyboard) switches to stack mid-drag.
    harness.rerenderStage(rerender, 'stack')
    expect(aboutItem.classList.contains('is-dragging')).toBe(false)
    expect(releaseCapture).toHaveBeenCalledWith(7)

    // Releasing the original pointer over the now-docked toy must NOT trigger navigation.
    dispatchPointer(aboutBtn, 'pointerup', { pointerId: 7, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()
  })

  it('pairs press and release when docked, rejects unmatched releases, and preserves keyboard activation', () => {
    createMatchMediaController(false)
    const harness = createStageHarness()
    const { container, unmount } = harness.renderStage('about')

    const stackBtn = container.querySelector<HTMLButtonElement>('.toy-stack button')!
    const aiBtn = container.querySelector<HTMLButtonElement>('.toy-agents button')!
    const stackSetCapture = vi.fn()
    stackBtn.setPointerCapture = stackSetCapture

    // 1. Unmatched pointerup over a docked toy never navigates.
    dispatchPointer(stackBtn, 'pointerup', { pointerId: 1, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 2. Press on agents, release on stack -> unmatched, no navigation, press cleared.
    dispatchPointer(aiBtn, 'pointerdown', { pointerId: 1, button: 0 })
    dispatchPointer(stackBtn, 'pointerup', { pointerId: 1, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 3. Competing docked touch does not steal ownership; only matching press+release activates.
    dispatchPointer(stackBtn, 'pointerdown', { pointerId: 1, button: 0 })
    expect(stackSetCapture).not.toHaveBeenCalled()
    dispatchPointer(aiBtn, 'pointerdown', { pointerId: 2, button: 0 })
    dispatchPointer(aiBtn, 'pointerup', { pointerId: 2, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // pointercancel clears docked press so subsequent pointerup does not activate.
    dispatchPointer(stackBtn, 'pointercancel', { pointerId: 1 })
    dispatchPointer(stackBtn, 'pointerup', { pointerId: 1, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 3b. Press docked toy, drag off onto background (window pointerup), then click another toy.
    dispatchPointer(aiBtn, 'pointerdown', { pointerId: 1, button: 0 })
    dispatchPointer(window as unknown as Element, 'pointerup', { pointerId: 1, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 4. Matched primary-button press & release activates exactly once.
    dispatchPointer(stackBtn, 'pointerdown', { pointerId: 5, button: 0 })
    dispatchPointer(stackBtn, 'pointerup', { pointerId: 5, button: 0 })
    expect(harness.onSelectRoom).toHaveBeenCalledTimes(1)
    expect(harness.onSelectRoom).toHaveBeenCalledWith('stack')

    // 5. Keyboard Enter and Space activation still work cleanly.
    fireEvent.keyDown(aiBtn, { key: 'Enter' })
    fireEvent.keyDown(stackBtn, { key: ' ' })
    expect(harness.onSelectRoom).toHaveBeenCalledTimes(3)
    expect(harness.onSelectRoom).toHaveBeenNthCalledWith(2, 'agents')
    expect(harness.onSelectRoom).toHaveBeenNthCalledWith(3, 'stack')

    // 6. Unmount while holding a docked press cleans up cleanly.
    dispatchPointer(aiBtn, 'pointerdown', { pointerId: 9, button: 0 })
    unmount()
    dispatchPointer(window as unknown as Element, 'pointerup', { pointerId: 9, button: 0 })
    expect(harness.onSelectRoom).toHaveBeenCalledTimes(3)
  })

  it('passes compact and basinRadius contracts without waking on passive pointer moves', () => {
    const mm = createMatchMediaController(false)
    setViewportSize(859, 800)
    const harness = createStageHarness()
    const { container, rerender } = harness.renderStage(null)

    const pane = harness.getLatestPaneProps()!
    expect(pane.compact).toBe(true)
    expect(pane.basinRadius).toBe(BASIN_RADIUS_PX)


    const wakeSpy = vi.spyOn(pane.scheduler, 'wake')
    const shell = container.querySelector<HTMLDivElement>('.optical-basin-shell')!
    // Moving over the glass without grabbing a cup leaves the scene still.
    fireEvent.pointerEnter(shell)
    wakeSpy.mockClear()
    dispatchPointer(shell, 'pointermove', { clientX: 200, clientY: 150, isPrimary: true })
    expect(wakeSpy).not.toHaveBeenCalled()

    // Viewport crossing 859 -> 860 switches compact policy consistently.
    setViewportSize(860, 800)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(harness.getLatestPaneProps()?.compact).toBe(false)
    expect(harness.getLatestPaneProps()?.basinRadius).toBe(BASIN_RADIUS_PX)

    // Docked: pointer moves and leave must NEVER wake the scheduler.
    harness.rerenderStage(rerender, 'about')
    wakeSpy.mockClear()
    dispatchPointer(shell, 'pointermove', { clientX: 400, clientY: 300, isPrimary: true })
    dispatchPointer(shell, 'pointermove', { clientX: 500, clientY: 350, isPrimary: true })
    fireEvent.pointerLeave(shell)
    expect(wakeSpy).not.toHaveBeenCalled()

    // Reduced motion at home: pointer moves and leave must NEVER wake the scheduler.
    harness.rerenderStage(rerender, null)
    act(() => {
      mm.setReducedMotion(true)
    })
    wakeSpy.mockClear()
    dispatchPointer(shell, 'pointermove', { clientX: 100, clientY: 100, isPrimary: true })
    dispatchPointer(shell, 'pointermove', { clientX: 300, clientY: 200, isPrimary: true })
    fireEvent.pointerLeave(shell)
    expect(wakeSpy).not.toHaveBeenCalled()
  })
})

describe('A2 · Single cancellable room transition and non-stealing focus', () => {
  it('commits an initial deep link once cleanly without firing a spurious same-side 70ms timer (including under StrictMode)', () => {
    vi.useFakeTimers()
    createMatchMediaController(false)
    const harness = createStageHarness()

    const { container } = render(
      <StrictMode>
        <WorldStage
          lang="en"
          resolvedTheme="light"
          activeRoom="stack"
          onSelectRoom={harness.onSelectRoom}
          onGoHome={harness.onGoHome}
        />
      </StrictMode>,
    )

    const stackSection = container.querySelector<HTMLElement>('section[data-room-id="stack"]')!
    const heading = stackSection.querySelector<HTMLHeadingElement>('#room-heading')!
    const innerBtn = stackSection.querySelector<HTMLButtonElement>('button')!

    // Deep link settled and focused once immediately on mount.
    expect(stackSection.classList.contains('active')).toBe(true)
    expect(stackSection.classList.contains('settled')).toBe(true)
    expect(document.activeElement).toBe(heading)
    expect(harness.getHeadingFocusCount('stack')).toBe(1)

    // User immediately Tabs to an inner control; advancing timers must NOT re-focus #room-heading.
    innerBtn.focus()
    expect(document.activeElement).toBe(innerBtn)
    act(() => {
      vi.advanceTimersByTime(600)
    })
    expect(document.activeElement).toBe(innerBtn)
    expect(harness.getHeadingFocusCount('stack')).toBe(1)
  })

  it('cancels older timers on rapid A -> B -> home and A -> B -> A transitions', () => {
    vi.useFakeTimers()
    createMatchMediaController(false)
    const harness = createStageHarness()

    const { container, rerender } = harness.renderStage(null)

    // Rapid Home -> about -> stack -> home before any timer settles.
    harness.rerenderStage(rerender, 'about')
    act(() => {
      vi.advanceTimersByTime(40)
    })
    harness.rerenderStage(rerender, 'stack')
    act(() => {
      vi.advanceTimersByTime(40)
    })
    harness.rerenderStage(rerender, null)

    // Advance past both 480ms cross-side cap and 400ms exit hold.
    act(() => {
      vi.advanceTimersByTime(600)
    })

    expect(harness.getHeadingFocusCount('about')).toBe(0)
    expect(harness.getHeadingFocusCount('stack')).toBe(0)
    expect(container.querySelector('section.room.settled')).toBeNull()

    // Settle in about, then rapid about -> stack -> about.
    harness.rerenderStage(rerender, 'about')
    act(() => {
      vi.advanceTimersByTime(480)
    })
    expect(
      container.querySelector('section[data-room-id="about"]')?.classList.contains('settled'),
    ).toBe(true)
    expect(harness.getHeadingFocusCount('about')).toBe(1)

    harness.rerenderStage(rerender, 'stack')
    act(() => {
      vi.advanceTimersByTime(50)
    })
    harness.rerenderStage(rerender, 'about')
    act(() => {
      vi.advanceTimersByTime(480)
    })

    expect(harness.getHeadingFocusCount('stack')).toBe(0)
    expect(
      container.querySelector('section[data-room-id="about"]')?.classList.contains('settled'),
    ).toBe(true)
    expect(
      container.querySelector('section[data-room-id="stack"]')?.classList.contains('settled'),
    ).toBe(false)
  })

  it('preserves user focus when the user Tabs into the destination room before transition settles', () => {
    vi.useFakeTimers()
    createMatchMediaController(false)
    const harness = createStageHarness()

    const { container, rerender } = harness.renderStage(null)

    // Start cross-side transition to stack (not settled yet before 480ms / camera settle).
    harness.rerenderStage(rerender, 'stack')
    const stackSection = container.querySelector<HTMLElement>('section[data-room-id="stack"]')!
    const innerBtn = stackSection.querySelector<HTMLButtonElement>('button')!
    expect(stackSection.classList.contains('active')).toBe(true)
    expect(stackSection.classList.contains('settled')).toBe(false)

    // User Tabs directly into an interactive control inside the destination room early.
    innerBtn.focus()
    expect(document.activeElement).toBe(innerBtn)

    // Transition finishes: settles visually WITHOUT stealing focus back to #room-heading!
    act(() => {
      vi.advanceTimersByTime(480)
    })
    expect(stackSection.classList.contains('settled')).toBe(true)
    expect(document.activeElement).toBe(innerBtn)
    expect(harness.getHeadingFocusCount('stack')).toBe(0)
  })

  it('preserves same-side 70ms settle, outgoing 400ms slide hold, and reduced-motion 0ms settle', () => {
    vi.useFakeTimers()
    const mm = createMatchMediaController(false)
    setViewportSize(1280, 800)
    const harness = createStageHarness()

    const { container, rerender } = harness.renderStage('agents')
    expect(
      container.querySelector('section[data-room-id="agents"]')?.classList.contains('settled'),
    ).toBe(true)

    // Same-side desktop navigation: agents (left) -> operations (left) uses 70ms timer.
    harness.rerenderStage(rerender, 'operations')
    const orderSection = container.querySelector<HTMLElement>('section[data-room-id="operations"]')!
    expect(orderSection.classList.contains('settled')).toBe(false)
    act(() => {
      vi.advanceTimersByTime(69)
    })
    expect(orderSection.classList.contains('settled')).toBe(false)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(orderSection.classList.contains('settled')).toBe(true)
    expect(document.activeElement).toBe(orderSection.querySelector('#room-heading'))

    // Exit to Home holds outgoing settled visual state for 400ms.
    harness.rerenderStage(rerender, null)
    act(() => {
      vi.advanceTimersByTime(399)
    })
    expect(orderSection.classList.contains('settled')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(orderSection.classList.contains('settled')).toBe(false)

    // Reduced motion commits both room entry and Home exit with 0ms hold.
    act(() => {
      mm.setReducedMotion(true)
    })
    harness.rerenderStage(rerender, 'about')
    const aboutSection = container.querySelector<HTMLElement>('section[data-room-id="about"]')!
    expect(aboutSection.classList.contains('settled')).toBe(true)
    expect(document.activeElement).toBe(aboutSection.querySelector('#room-heading'))

    harness.rerenderStage(rerender, null)
    expect(aboutSection.classList.contains('settled')).toBe(false)
  })

  it('finishes a running slide exactly once when reduced motion is enabled mid-flight', () => {
    vi.useFakeTimers()
    const media = createMatchMediaController(false)
    const harness = createStageHarness()
    const { container, rerender } = harness.renderStage(null)
    harness.rerenderStage(rerender, 'stack')
    expect(container.querySelector('.room.settled')).toBeNull()

    act(() => media.setReducedMotion(true))
    expect(container.querySelector('.room.settled')?.getAttribute('data-room-id')).toBe('stack')
    expect(harness.getHeadingFocusCount('stack')).toBe(1)

    act(() => media.setReducedMotion(false))
    act(() => { vi.advanceTimersByTime(600) })
    expect(harness.getHeadingFocusCount('stack')).toBe(1)
  })

  it('ignores stale camera onSettle callbacks and commits only the latest cross-side transition', () => {
    vi.useFakeTimers()
    createMatchMediaController(false)

    const subscriptions = vi.spyOn(WorldSimulation.prototype, 'setOnSettle')
    const harness = createStageHarness()
    const { container, rerender } = harness.renderStage(null)
    const settled = () => container.querySelector('.room.settled')?.getAttribute('data-room-id')
    const navigate = (room: RoomId | null) => harness.rerenderStage(rerender, room)

    navigate('about')
    const stale = subscriptions.mock.calls.at(-1)![0]!
    navigate('stack')
    const current = subscriptions.mock.calls.at(-1)![0]!
    act(() => {
      stale('about')
      current('about')
    })
    expect(settled()).toBeUndefined()
    expect(harness.getHeadingFocusCount('about')).toBe(0)

    act(() => current('stack'))
    expect(settled()).toBe('stack')
    act(() => { vi.advanceTimersByTime(600) })
    expect(harness.getHeadingFocusCount('stack')).toBe(1)

    navigate('about')
    const outgoing = subscriptions.mock.calls.at(-1)![0]!
    navigate(null)
    act(() => outgoing('about'))
    expect(settled()).toBe('stack')
    expect(harness.getHeadingFocusCount('about')).toBe(0)
    act(() => { vi.advanceTimersByTime(400) })
    expect(settled()).toBeUndefined()
  })
})
