import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { StrictMode, createElement, useRef, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ROOM_IDS, type RoomId } from '@/domain'
import {
  BASIN_RADIUS_PX,
  DRAG_THRESHOLD_PX,
  FrameScheduler,
  MAX_FLICK_SPEED,
  WorldSimulation,
  type FrameSchedulerHandle,
  type PaneFrameInput,
} from '@/engine'
import type { CreatureProps } from '@/adapters/GlassCreature'
import { WorldStage, type WorldStageHandle } from '@/features/world'
import type { RoomRenderProps, WorldPaneRenderProps } from '@/features/world/types'
import { useWorldLifecycle } from '@/features/world/useWorldLifecycle'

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
  const PointerEventCtor =
    typeof window.PointerEvent === 'function' ? window.PointerEvent : MouseEvent
  const event = new PointerEventCtor(type, {
    bubbles: true,
    cancelable: type !== 'lostpointercapture',
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    pointerId: init.pointerId ?? 1,
    isPrimary: init.isPrimary ?? true,
  } as PointerEventInit)
  if (!('pointerId' in event) || (event as PointerEvent).pointerId !== (init.pointerId ?? 1)) {
    Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 })
  }
  if (!('isPrimary' in event)) {
    Object.defineProperty(event, 'isPrimary', { value: init.isPrimary ?? true })
  }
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
    expect(sim.getToyMotion(id).dragging).toBe(expected)
    const emitter = pane.toys.find((toy) => toy.id === id)
    expect(emitter?.dragging).toBe(expected)
  }
}

interface StageHarness {
  readonly onSelectRoom: ReturnType<typeof vi.fn<(room: RoomId) => void>>
  readonly onGoHome: ReturnType<typeof vi.fn<() => void>>
  readonly getLatestPaneProps: () => WorldPaneRenderProps | null
  readonly getLatestCreatureProps: (id: RoomId) => CreatureProps | undefined
  readonly getHeadingFocusCount: (id: RoomId) => number
  readonly renderStage: (activeRoom: RoomId | null) => ReturnType<typeof render>
  readonly rerenderStage: (
    rerender: ReturnType<typeof render>['rerender'],
    activeRoom: RoomId | null,
  ) => void
}

function createStageHarness(stageRef?: { current: WorldStageHandle | null }): StageHarness {
  const onSelectRoom = vi.fn<(room: RoomId) => void>()
  const onGoHome = vi.fn<() => void>()
  let latestPaneProps: WorldPaneRenderProps | null = null
  const creaturePropsById = new Map<RoomId, CreatureProps>()
  const headingFocusCounts = new Map<RoomId, number>()

  const makeElement = (activeRoom: RoomId | null) =>
    createElement(WorldStage, {
      lang: 'en',
      resolvedTheme: 'light',
      activeRoom,
      onSelectRoom,
      onGoHome,
      ...(stageRef ? { stageRef } : {}),
      renderPane: (props: WorldPaneRenderProps): ReactNode => {
        latestPaneProps = props
        return createElement('div', { 'data-testid': 'pane-stub' })
      },
      renderCreature: (props: CreatureProps): ReactNode => {
        creaturePropsById.set(props.id, props)
        return createElement('span', {
          'data-creature': props.id,
          'data-still': String(props.still),
        })
      },
      renderSpecimen: (id: RoomId) => createElement('span', { 'data-specimen': id }),
      renderRoom: ({ room, active, settled, headingRef }: RoomRenderProps): ReactNode =>
        createElement(
          'div',
          { 'data-room-body': room, 'data-settled': String(settled) },
          createElement(
            'h1',
            {
              ref: (el: HTMLHeadingElement | null) => {
                headingRef(el)
                if (el && !el.dataset.focusTracked) {
                  el.dataset.focusTracked = 'true'
                  const nativeFocus = el.focus.bind(el)
                  el.focus = (options?: FocusOptions) => {
                    headingFocusCounts.set(room, (headingFocusCounts.get(room) ?? 0) + 1)
                    nativeFocus(options)
                  }
                }
              },
              id: active ? 'room-heading' : undefined,
              tabIndex: active ? -1 : undefined,
            },
            room,
          ),
          createElement(
            'button',
            {
              type: 'button',
              'data-testid': `inner-btn-${room}`,
            },
            `Action ${room}`,
          ),
        ),
    })

  return {
    onSelectRoom,
    onGoHome,
    getLatestPaneProps: () => latestPaneProps,
    getLatestCreatureProps: (id: RoomId) => creaturePropsById.get(id),
    getHeadingFocusCount: (id: RoomId) => headingFocusCounts.get(id) ?? 0,
    renderStage: (activeRoom: RoomId | null) => render(makeElement(activeRoom)),
    rerenderStage: (rerender, activeRoom) => rerender(makeElement(activeRoom)),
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

    expect(sim.pointerDownToy('about', 1, about.x, about.y, 10)).toBe(true)
    assertAllDraggingSynced(sim, 'about')

    // Competing pointer is rejected without mutating existing drag or any dragging flag.
    expect(sim.pointerDownToy('stack', 2, stack.x, stack.y, 10)).toBe(false)
    assertAllDraggingSynced(sim, 'about')

    // Competing pointer moves are ignored.
    expect(sim.pointerMoveToy('stack', 2, stack.x + 30, stack.y + 30, 20)).toBe(false)
    assertAllDraggingSynced(sim, 'about')

    expect(sim.pointerUpToy('about', 1, false, 40)).toEqual({ kind: 'click', id: 'about' })
    assertAllDraggingSynced(sim, null)

    expect(sim.pointerUpToy('stack', 2, false, 50)).toEqual({ kind: 'noop' })
    sim.step(0.016, 0.04)

    expect(sim.getBodies().filter((body) => body.dragging)).toEqual([])
    assertAllDraggingSynced(sim, null)
  })

  it('reproduces audit A1 dual-pointer interleaving cleanly when releasing stack then about', () => {
    const sim = new WorldSimulation(390, 844)
    const about = sim.getBody('about')
    const stack = sim.getBody('stack')

    expect(sim.pointerDownToy('about', 1, about.x, about.y, 10)).toBe(true)
    expect(sim.pointerDownToy('stack', 2, stack.x, stack.y, 10)).toBe(false)
    assertAllDraggingSynced(sim, 'about')

    // Releasing the rejected second pointer leaves the original drag intact.
    expect(sim.pointerUpToy('stack', 2, false, 40)).toEqual({ kind: 'noop' })
    assertAllDraggingSynced(sim, 'about')

    expect(sim.pointerUpToy('about', 1, false, 50)).toEqual({ kind: 'click', id: 'about' })
    sim.step(0.016, 0.04)

    expect(sim.getBodies().filter((body) => body.dragging)).toEqual([])
    assertAllDraggingSynced(sim, null)
  })

  it('synchronizes dragging across cancelDrag, setActiveRoom, click, flick, and pause-before-release', () => {
    const sim = new WorldSimulation(1280, 800)
    const basinRect = { left: 16, top: 82, width: 1248, height: 694 }
    sim.setBasinRect(basinRect)

    // 1. Idempotent cancelDrag with mismatch guard and velocity reset.
    const about = sim.getBody('about')
    expect(
      sim.pointerDownToy('about', 1, basinRect.left + about.x, basinRect.top + about.y, 0, basinRect),
    ).toBe(true)
    sim.pointerMoveToy(
      'about',
      1,
      basinRect.left + about.x + 40,
      basinRect.top + about.y + 15,
      16,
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
    expect(sim.pointerUpToy('about', 1, false, 30)).toEqual({ kind: 'noop' })

    // 2. Navigation (setActiveRoom) clears active drag across body, motion, and paneInput.
    const ai = sim.getBody('ai-rag')
    expect(sim.pointerDownToy('ai-rag', 3, basinRect.left + ai.x, basinRect.top + ai.y, 100)).toBe(
      true,
    )
    assertAllDraggingSynced(sim, 'ai-rag')
    sim.setActiveRoom('stack')
    assertAllDraggingSynced(sim, null)
    expect(sim.pointerUpToy('ai-rag', 3, false, 120)).toEqual({ kind: 'noop' })

    // 3. Return home and verify click threshold, flick clamping, and pause-before-release flick cancel.
    sim.setActiveRoom(null)
    for (let i = 0; i < 180; i++) sim.step(1 / 60, i / 60)

    const order = sim.getBody('order-flow')
    const sx = basinRect.left + order.x
    const sy = basinRect.top + order.y

    // Sub-threshold movement is a click.
    expect(sim.pointerDownToy('order-flow', 4, sx, sy, 200)).toBe(true)
    sim.pointerMoveToy('order-flow', 4, sx + DRAG_THRESHOLD_PX - 2, sy, 215)
    expect(sim.pointerUpToy('order-flow', 4, false, 225)).toEqual({
      kind: 'click',
      id: 'order-flow',
    })
    assertAllDraggingSynced(sim, null)

    // Fast flick clamps to MAX_FLICK_SPEED.
    expect(sim.pointerDownToy('order-flow', 5, sx, sy, 300)).toBe(true)
    sim.pointerMoveToy('order-flow', 5, sx + 120, sy + 20, 316)
    sim.pointerMoveToy('order-flow', 5, sx + 260, sy + 40, 330)
    const flick = sim.pointerUpToy('order-flow', 5, false, 340)
    expect(flick.kind).toBe('flick')
    expect(Math.hypot(flick.vx ?? 0, flick.vy ?? 0)).toBeCloseTo(MAX_FLICK_SPEED, 1)
    assertAllDraggingSynced(sim, null)

    // Pause > 75ms before release cancels the flick velocity.
    expect(sim.pointerDownToy('order-flow', 6, sx, sy, 500)).toBe(true)
    sim.pointerMoveToy('order-flow', 6, sx + 80, sy, 520)
    const paused = sim.pointerUpToy('order-flow', 6, false, 650)
    expect(paused).toEqual({ kind: 'flick', id: 'order-flow', vx: 0, vy: 0 })
    expect(sim.getBody('order-flow').vx).toBe(0)
    expect(sim.getBody('order-flow').vy).toBe(0)
  })

  it('tracks stable pointerState without polluting PaneFrameInput and gates wake return values', () => {
    const sim = new WorldSimulation(1280, 800)
    sim.setBasinRect({ left: 0, top: 0, width: 1248, height: 694 })

    const pointerRef = sim.getPointerState()
    const paneInput: PaneFrameInput = sim.getPaneInput()
    expect('pointerNx' in paneInput).toBe(false)
    expect('pointerNy' in paneInput).toBe(false)
    expect('pointerInside' in paneInput).toBe(false)
    expect(pointerRef).toEqual({ nx: 0.5, ny: 0.5, inside: false })

    // At home with motion enabled: entering & moving wakes; duplicate coords do not.
    expect(sim.pointerMoveBasin(124.8, 69.4)).toBe(true)
    expect(sim.getPointerState()).toBe(pointerRef)
    expect(pointerRef.inside).toBe(true)
    expect(pointerRef.nx).toBeCloseTo(0.1, 3)
    expect(pointerRef.ny).toBeCloseTo(0.1, 3)
    expect(sim.pointerMoveBasin(124.8, 69.4)).toBe(false)
    expect(sim.pointerMoveBasin(624, 347)).toBe(true)
    expect(sim.pointerLeaveBasin()).toBe(true)
    expect(pointerRef.inside).toBe(false)
    expect(sim.pointerLeaveBasin()).toBe(false)

    // While docked: pointer moves and leaves never return true (never wake sleeping scene).
    sim.setActiveRoom('about')
    expect(sim.pointerMoveBasin(300, 200)).toBe(false)
    expect(sim.pointerMoveBasin(500, 400)).toBe(false)
    expect(sim.pointerLeaveBasin()).toBe(false)

    // Under reduced motion at home: pointer moves and leaves never wake.
    sim.setActiveRoom(null)
    sim.setReducedMotion(true)
    expect(sim.pointerMoveBasin(400, 300)).toBe(false)
    expect(sim.pointerLeaveBasin()).toBe(false)
  })
})

describe('A1 · WorldStage pointer capture, cancellation, docked press/release, and wake gating', () => {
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

    // 4. Ordinary home drag beyond threshold flicks without navigating.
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

    const aboutCreature = harness.getLatestCreatureProps('about')!
    dispatchPointer(aboutBtn, 'pointerdown', { pointerId: 11, button: 0, clientX: 100, clientY: 100 })
    expect(setCapture).toHaveBeenCalledWith(11)
    expect(aboutCreature.getMotion('about').dragging).toBe(true)

    unmount()
    expect(releaseCapture).toHaveBeenCalledWith(11)
    expect(aboutCreature.getMotion('about').dragging).toBe(false)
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
    const aiBtn = container.querySelector<HTMLButtonElement>('.toy-ai-rag button')!
    const stackSetCapture = vi.fn()
    stackBtn.setPointerCapture = stackSetCapture

    // 1. Unmatched pointerup over a docked toy never navigates.
    dispatchPointer(stackBtn, 'pointerup', { pointerId: 1, button: 0 })
    expect(harness.onSelectRoom).not.toHaveBeenCalled()

    // 2. Press on ai-rag, release on stack -> unmatched, no navigation, press cleared.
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
    expect(harness.onSelectRoom).toHaveBeenNthCalledWith(2, 'ai-rag')
    expect(harness.onSelectRoom).toHaveBeenNthCalledWith(3, 'stack')

    // 6. Unmount while holding a docked press cleans up cleanly.
    dispatchPointer(aiBtn, 'pointerdown', { pointerId: 9, button: 0 })
    unmount()
    dispatchPointer(window as unknown as Element, 'pointerup', { pointerId: 9, button: 0 })
    expect(harness.onSelectRoom).toHaveBeenCalledTimes(3)
  })

  it('passes compact, basinRadius, and pointerRef contracts and never wakes sleeping docked/reduced-motion scenes on pointer moves', () => {
    const mm = createMatchMediaController(false)
    setViewportSize(859, 800)
    const harness = createStageHarness()
    const { container, rerender } = harness.renderStage(null)

    const pane = harness.getLatestPaneProps()!
    expect(pane.compact).toBe(true)
    expect(pane.basinRadius).toBe(BASIN_RADIUS_PX)

    const aboutCreature = harness.getLatestCreatureProps('about')!
    expect(aboutCreature.pointerRef.current).toEqual({ nx: 0.5, ny: 0.5, inside: false })

    const wakeSpy = vi.spyOn(pane.scheduler, 'wake')
    const shell = container.querySelector<HTMLDivElement>('.optical-basin-shell')!
    shell.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect

    // Sync basin rect on pointer enter, then verify home pointer move updates pointerRef and wakes.
    fireEvent.pointerEnter(shell)
    wakeSpy.mockClear()
    dispatchPointer(shell, 'pointermove', { clientX: 200, clientY: 150, isPrimary: true })
    expect(aboutCreature.pointerRef.current.inside).toBe(true)
    expect(aboutCreature.pointerRef.current.nx).toBeCloseTo(0.25, 3)
    expect(aboutCreature.pointerRef.current.ny).toBeCloseTo(0.25, 3)
    expect(wakeSpy).toHaveBeenCalledTimes(1)

    // Identical pointer move does not wake redundantly.
    dispatchPointer(shell, 'pointermove', { clientX: 200, clientY: 150, isPrimary: true })
    expect(wakeSpy).toHaveBeenCalledTimes(1)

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
      createElement(
        StrictMode,
        null,
        createElement(WorldStage, {
          lang: 'en',
          resolvedTheme: 'light',
          activeRoom: 'stack',
          onSelectRoom: harness.onSelectRoom,
          onGoHome: harness.onGoHome,
          renderPane: () => createElement('div', { 'data-testid': 'pane-stub' }),
          renderCreature: ({ id }) => createElement('span', { 'data-creature': id }),
          renderSpecimen: (id) => createElement('span', { 'data-specimen': id }),
          renderRoom: ({ room, active, settled, headingRef }) =>
            createElement(
              'div',
              { 'data-room-body': room, 'data-settled': String(settled) },
              createElement(
                'h1',
                {
                  ref: (el: HTMLHeadingElement | null) => {
                    headingRef(el)
                    if (el && !el.dataset.focusTracked) {
                      el.dataset.focusTracked = 'true'
                      const nativeFocus = el.focus.bind(el)
                      el.focus = (options?: FocusOptions) => {
                        el.dataset.focusCount = String(Number(el.dataset.focusCount ?? '0') + 1)
                        nativeFocus(options)
                      }
                    }
                  },
                  id: active ? 'room-heading' : undefined,
                  tabIndex: active ? -1 : undefined,
                },
                room,
              ),
              createElement(
                'button',
                { type: 'button', 'data-testid': `inner-btn-${room}` },
                `Action ${room}`,
              ),
            ),
        }),
      ),
    )

    const stackSection = container.querySelector<HTMLElement>('section[data-room-id="stack"]')!
    const heading = stackSection.querySelector<HTMLHeadingElement>('#room-heading')!
    const innerBtn = stackSection.querySelector<HTMLButtonElement>('[data-testid="inner-btn-stack"]')!

    // Deep link settled and focused once immediately on mount.
    expect(stackSection.classList.contains('active')).toBe(true)
    expect(stackSection.classList.contains('settled')).toBe(true)
    expect(document.activeElement).toBe(heading)
    expect(heading.dataset.focusCount).toBe('1')

    // User immediately Tabs to an inner control; advancing timers must NOT re-focus #room-heading.
    innerBtn.focus()
    expect(document.activeElement).toBe(innerBtn)
    act(() => {
      vi.advanceTimersByTime(600)
    })
    expect(document.activeElement).toBe(innerBtn)
    expect(heading.dataset.focusCount).toBe('1')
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
    const innerBtn = stackSection.querySelector<HTMLButtonElement>('[data-testid="inner-btn-stack"]')!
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

    const { container, rerender } = harness.renderStage('ai-rag')
    expect(
      container.querySelector('section[data-room-id="ai-rag"]')?.classList.contains('settled'),
    ).toBe(true)

    // Same-side desktop navigation: ai-rag (left) -> order-flow (left) uses 70ms timer.
    harness.rerenderStage(rerender, 'order-flow')
    const orderSection = container.querySelector<HTMLElement>('section[data-room-id="order-flow"]')!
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

    const sim = new WorldSimulation(1280, 800)
    let capturedOnSettle: ((room: RoomId) => void) | undefined
    const origSetOnSettle = sim.setOnSettle.bind(sim)
    vi.spyOn(sim, 'setOnSettle').mockImplementation((cb) => {
      capturedOnSettle = cb
      origSetOnSettle(cb)
    })

    const scheduler: FrameSchedulerHandle = new FrameScheduler({
      requestFrame: () => 1,
      cancelFrame: () => {},
      isHidden: () => false,
    })
    const focusRoomHeading = vi.fn<(room: RoomId | null) => boolean>(() => true)
    let latestSettled: RoomId | null = null

    function LifecycleProbe({ activeRoom }: { readonly activeRoom: RoomId | null }) {
      const viewportRef = useRef<HTMLElement | null>(null)
      const worldRef = useRef<HTMLDivElement | null>(null)
      const basinWrapRef = useRef<HTMLDivElement | null>(null)
      const headlineRef = useRef<HTMLDivElement | null>(null)
      const roomRefs = useRef<Partial<Record<RoomId, HTMLElement | null>>>({})
      const itemRefs = useRef<Partial<Record<RoomId, HTMLDivElement | null>>>({})
      const lensRefs = useRef<Partial<Record<RoomId, HTMLButtonElement | null>>>({})

      const { settledRoom } = useWorldLifecycle({
        sim,
        scheduler,
        activeRoom,
        viewportRef,
        worldRef,
        basinWrapRef,
        headlineRef,
        roomRefs,
        itemRefs,
        lensRefs,
        syncBasinRect: () => {},
        focusRoomHeading,
        onClearPeek: () => {},
      })
      latestSettled = settledRoom
      return null
    }

    const { rerender } = render(createElement(LifecycleProbe, { activeRoom: null }))

    // Start cross-side transition to 'about', then immediately switch to 'stack'.
    rerender(createElement(LifecycleProbe, { activeRoom: 'about' }))
    rerender(createElement(LifecycleProbe, { activeRoom: 'stack' }))

    // Stale camera settle for 'about' must be ignored completely.
    act(() => {
      capturedOnSettle?.('about')
    })
    expect(latestSettled).toBeNull()
    expect(focusRoomHeading).not.toHaveBeenCalled()

    // Camera settle for the active target 'stack' commits immediately (before 480ms fallback).
    act(() => {
      capturedOnSettle?.('stack')
    })
    expect(latestSettled).toBe('stack')
    expect(focusRoomHeading).toHaveBeenCalledTimes(1)
    expect(focusRoomHeading).toHaveBeenCalledWith('stack')

    // Advancing past the old 480ms timeout must not duplicate commits or focus calls.
    act(() => {
      vi.advanceTimersByTime(600)
    })
    expect(focusRoomHeading).toHaveBeenCalledTimes(1)

    // Verify stale onSettle is also ignored after transitioning to Home.
    rerender(createElement(LifecycleProbe, { activeRoom: 'about' }))
    rerender(createElement(LifecycleProbe, { activeRoom: null }))
    act(() => {
      capturedOnSettle?.('about')
    })
    expect(latestSettled).toBe('stack') // still holding outgoing slide until 400ms
    expect(focusRoomHeading).toHaveBeenCalledTimes(1)
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(latestSettled).toBeNull()

    scheduler.dispose()
  })
})
