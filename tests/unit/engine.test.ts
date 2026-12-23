import { createElement } from 'react'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ROOM_IDS, ROOM_REGISTRY, SWITCH_KEYCAPS, type RoomId } from '@/domain'
import {
  DRAG_THRESHOLD_PX,
  FrameScheduler,
  MAX_FLICK_SPEED,
  WorldSimulation,
  computeBasinRect,
  computeMetrics,
  computePeekPosition,
  computeRoomRects,
  computeToyBorderRadius,
  getBasinBounds,
  getCameraTarget,
  getDockedPoint,
  getHomePoint,
  type FramePhase,
} from '@/engine'
import {
  DockPeekCard,
  TOY_RENDERERS,
  WorldStage,
} from '@/features/world'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('engine layout math', () => {
  it('computes wide, medium, and compact LayoutMetrics with exact parity', () => {
    const wide = computeMetrics(1280, 800)
    expect(wide).toEqual({
      w: 1280,
      h: 800,
      compact: false,
      basinW: 1248,
      basinH: 694,
      basinYOffset: 18,
      dockH: 112,
      dockV: 133,
      topChrome: 64,
      rimGap: 24,
      dockSize: 64,
    })

    const medium = computeMetrics(960, 760)
    expect(medium.compact).toBe(false)
    expect(medium.dockH).toBe(142)
    expect(medium.dockV).toBe(114)
    expect(medium.basinW).toBe(928)
    expect(medium.basinH).toBe(654)

    const compact = computeMetrics(390, 844)
    expect(compact).toEqual({
      w: 390,
      h: 844,
      compact: true,
      basinW: 366,
      basinH: 766,
      basinYOffset: 16,
      dockH: 82,
      dockV: 0,
      topChrome: 58,
      rimGap: 14,
      dockSize: 44,
    })
  })

  it('computes camera targets for home, all 4 desktop sides, and compact top-override', () => {
    const wide = computeMetrics(1280, 800)
    expect(getCameraTarget(null, wide)).toEqual([640, 400])
    expect(getCameraTarget('about', wide)).toEqual([640, 800 - 112 + 694 * 0.5 - 18])
    expect(getCameraTarget('stack', wide)).toEqual([640, 112 - 694 * 0.5 - 18])
    expect(getCameraTarget('ai-rag', wide)).toEqual([1280 - 133 + 1248 * 0.5, 400])
    expect(getCameraTarget('order-flow', wide)).toEqual(getCameraTarget('ai-rag', wide))
    expect(getCameraTarget('analytics', wide)).toEqual([133 - 1248 * 0.5, 400])

    const compact = computeMetrics(390, 844)
    const expectedTop: [number, number] = [195, 844 - 82 + 766 * 0.5 - 16]
    for (const id of ROOM_IDS) {
      expect(getCameraTarget(id, compact)).toEqual(expectedTop)
    }
  })

  it('clamps getHomePoint within getBasinBounds and lays out symmetric getDockedPoint slots', () => {
    const wide = computeMetrics(1280, 800)
    const compact = computeMetrics(390, 844)

    for (const m of [wide, compact]) {
      for (const id of ROOM_IDS) {
        const shape = m.compact
          ? ROOM_REGISTRY[id].toy.compactShape
          : ROOM_REGISTRY[id].toy.wideShape
        const bounds = getBasinBounds(m, shape.w, shape.h)
        const [hx, hy] = getHomePoint(id, m)
        expect(hx).toBeGreaterThanOrEqual(bounds.left)
        expect(hx).toBeLessThanOrEqual(bounds.right)
        expect(hy).toBeGreaterThanOrEqual(bounds.top)
        expect(hy).toBeLessThanOrEqual(bounds.bottom)
      }
    }

    // Center slot (orderIndex 2) sits at exact basin midpoint along the dock axis
    expect(getDockedPoint(2, 'about', wide)).toEqual([wide.basinW * 0.5, wide.dockH * 0.5])
    expect(getDockedPoint(2, 'stack', wide)).toEqual([
      wide.basinW * 0.5,
      wide.basinH - wide.dockH * 0.5,
    ])
    expect(getDockedPoint(2, 'ai-rag', wide)).toEqual([wide.dockV * 0.5, wide.basinH * 0.5])
    expect(getDockedPoint(2, 'analytics', wide)).toEqual([
      wide.basinW - wide.dockV * 0.5,
      wide.basinH * 0.5,
    ])

    // Symmetry of outer slots around center
    const [x0] = getDockedPoint(0, 'about', wide)
    const [x4] = getDockedPoint(4, 'about', wide)
    expect((x0 + x4) / 2).toBeCloseTo(wide.basinW * 0.5, 5)

    // Medium desktop (<1040) bottom strip Y offset parity
    const med = computeMetrics(960, 760)
    expect(getDockedPoint(2, 'stack', med)[1]).toBe(med.basinH - 46)
  })

  it('computes pure room and basin rects without DOM access', () => {
    const wide = computeMetrics(1280, 800)
    const basin = computeBasinRect(wide)
    expect(basin).toEqual({
      left: -624,
      top: -329,
      width: 1248,
      height: 694,
    })

    const rects = computeRoomRects(wide)
    expect(rects.about.top + rects.about.height).toBeCloseTo(basin.top - wide.rimGap, 5)
    expect(rects.stack.top).toBeCloseTo(basin.top + basin.height + wide.rimGap, 5)
    expect(rects['ai-rag'].left + rects['ai-rag'].width).toBeCloseTo(
      basin.left - wide.rimGap,
      5,
    )
    expect(rects['order-flow']).toEqual(rects['ai-rag'])
    expect(rects.analytics.left).toBeCloseTo(basin.left + basin.width + wide.rimGap, 5)

    // Compact maps all rooms to top
    const compact = computeMetrics(390, 844)
    const compactRects = computeRoomRects(compact)
    for (const id of ROOM_IDS) {
      expect(compactRects[id]).toEqual(compactRects.about)
    }
  })

  it('computes and clamps computePeekPosition inside passed viewport dimensions', () => {
    const base = {
      x: 600,
      y: 320,
      basinLeft: 100,
      basinRight: 1180,
      basinTop: 700,
      basinBottom: 200,
      viewportW: 1280,
      viewportH: 800,
    }

    const topPeek = computePeekPosition({ ...base, activeSide: 'top' })
    expect(topPeek.side).toBe('top')
    expect(topPeek.left).toBeCloseTo(600 - 122, 5)
    expect(topPeek.top).toBeCloseTo(700 - 74 - 16, 5)

    const leftClamped = computePeekPosition({
      ...base,
      basinLeft: 10,
      y: 20,
      activeSide: 'left',
    })
    expect(leftClamped.left).toBe(16)
    expect(leftClamped.top).toBe(66)

    const rightClamped = computePeekPosition({
      ...base,
      basinRight: 1250,
      y: 900,
      activeSide: 'right',
    })
    expect(rightClamped.left).toBe(1280 - 244 - 16)
    expect(rightClamped.top).toBe(800 - 74 - 16)

    const bottomPeek = computePeekPosition({ ...base, activeSide: 'bottom' })
    expect(bottomPeek.side).toBe('bottom')
    expect(bottomPeek.top).toBe(200 + 16)

    expect(computeToyBorderRadius('about', 64, 64, 9999, true)).toBe(9999)
    expect(computeToyBorderRadius('ai-rag', 64, 64, 9999, true)).toBe(9999)
    expect(computeToyBorderRadius('stack', 64, 64, 22, true)).toBe(Math.round(64 * 0.26))
    expect(computeToyBorderRadius('stack', 152, 114, 22, false)).toBe(22)
  })
})

describe('FrameScheduler', () => {
  function createManualClock() {
    let nextId = 1
    let hidden = false
    const pending = new Map<number, FrameRequestCallback>()
    const requestFrame = (cb: FrameRequestCallback) => {
      const id = nextId++
      pending.set(id, cb)
      return id
    }
    const cancelFrame = (id: number) => {
      pending.delete(id)
    }
    const flushFrame = (now: number) => {
      const entries = Array.from(pending.entries())
      pending.clear()
      for (const [, cb] of entries) {
        cb(now)
      }
    }
    return {
      requestFrame,
      cancelFrame,
      flushFrame,
      pendingCount: () => pending.size,
      isHidden: () => hidden,
      setHidden: (v: boolean) => {
        hidden = v
      },
    }
  }

  it('executes registered tasks in deterministic phase order and auto-sleeps at 0fps', () => {
    const clock = createManualClock()
    const scheduler = new FrameScheduler({
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
      isHidden: clock.isHidden,
    })

    const order: FramePhase[] = []
    let keepAwake = true

    scheduler.register({
      id: 'w',
      phase: 'webgl',
      tick: () => {
        order.push('webgl')
        return false
      },
    })
    scheduler.register({
      id: 'd',
      phase: 'dom',
      tick: () => {
        order.push('dom')
        return false
      },
    })
    scheduler.register({
      id: 't',
      phase: 'toys',
      tick: () => {
        order.push('toys')
        return false
      },
    })
    scheduler.register({
      id: 'p',
      phase: 'physics',
      tick: () => {
        order.push('physics')
        return keepAwake
      },
    })

    expect(scheduler.isRunning()).toBe(true)
    expect(clock.pendingCount()).toBe(1)

    clock.flushFrame(1000)
    expect(order).toEqual(['physics', 'toys', 'dom', 'webgl'])
    expect(scheduler.isRunning()).toBe(true)

    order.length = 0
    keepAwake = false
    clock.flushFrame(1016)
    expect(order).toEqual(['physics', 'toys', 'dom', 'webgl'])
    expect(scheduler.isRunning()).toBe(false)
    expect(clock.pendingCount()).toBe(0)

    // Waking after a 60s sleep resets lastTime so dt never spikes
    let resumeDt = -1
    scheduler.register({
      id: 'probe',
      phase: 'physics',
      tick: (ctx) => {
        resumeDt = ctx.dt
        return false
      },
    })
    expect(scheduler.isRunning()).toBe(true)
    clock.flushFrame(61_016)
    expect(resumeDt).toBeCloseTo(1 / 60, 4)
    expect(scheduler.isRunning()).toBe(false)

    scheduler.dispose()
  })

  it('clamps dt to [0.001, 0.04], respects setReducedMotion, and pauses on document.hidden', () => {
    const clock = createManualClock()
    const scheduler = new FrameScheduler({
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
      isHidden: clock.isHidden,
    })

    const samples: Array<{ dt: number; reducedMotion: boolean }> = []
    scheduler.register({
      id: 'loop',
      phase: 'physics',
      tick: (ctx) => {
        samples.push({ dt: ctx.dt, reducedMotion: ctx.reducedMotion })
        return true
      },
    })

    clock.flushFrame(1000)
    clock.flushFrame(1000.1) // 0.0001s -> clamped to 0.001
    clock.flushFrame(6000.1) // 5s -> clamped to 0.04

    expect(samples[1].dt).toBeCloseTo(0.001, 6)
    expect(samples[2].dt).toBeCloseTo(0.04, 6)

    scheduler.setReducedMotion(true)
    clock.flushFrame(6016.1)
    expect(samples[3].reducedMotion).toBe(true)

    // Simulate tab hidden
    clock.setHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(scheduler.isRunning()).toBe(false)
    expect(clock.pendingCount()).toBe(0)

    // Calling wake() while hidden defers until visible
    scheduler.wake()
    expect(scheduler.isRunning()).toBe(false)

    // Resume on visible -> resets lastTime so dt stays nominal (no spike!)
    clock.setHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(scheduler.isRunning()).toBe(true)
    clock.flushFrame(99_000)
    expect(samples[4].dt).toBeCloseTo(1 / 60, 4)

    scheduler.dispose()
    scheduler.wake()
    expect(scheduler.isRunning()).toBe(false)
  })
})

describe('WorldSimulation', () => {
  it('orders bodies by ROOM_IDS, preserves drift seeds, and emits declarative ai-rag clarityAura', () => {
    const sim = new WorldSimulation(1280, 800)
    expect(sim.getBodies().map((b) => b.id)).toEqual([...ROOM_IDS])

    for (const id of ROOM_IDS) {
      const body = sim.getBody(id)
      expect(body.phase).toBeCloseTo(ROOM_REGISTRY[id].toy.driftPhase, 10)
      expect(body.speed).toBeCloseTo(ROOM_REGISTRY[id].toy.driftSpeed, 10)
    }

    const garden = sim.getGardenInput()
    expect(garden.toys.map((t) => t.id)).toEqual([...ROOM_IDS])
    // ai-rag is at canonical index 1 (NOT legacy index 2) and carries clarityAura declaratively
    expect(garden.toys[1].id).toBe('ai-rag')
    expect(garden.toys[1].clarityAura).toEqual({ idleAlpha: 0.26, scale: 0.92 })
    for (const toy of garden.toys) {
      if (toy.id !== 'ai-rag') {
        expect(toy.clarityAura).toBeUndefined()
      }
    }
  })

  it('converges camera & docked toys deterministically, fires onSettle once, and sleeps at 0fps', () => {
    const settledRooms: RoomId[] = []
    const sim = new WorldSimulation(1280, 800, {
      onSettle: (room) => settledRooms.push(room),
    })

    sim.setActiveRoom('ai-rag')
    expect(sim.getPhase()).toBe('docked')
    expect(sim.isDockSettled()).toBe(false)

    let elapsed = 0
    let active = true
    let steps = 0
    while (active && steps < 300) {
      elapsed += 1 / 60
      active = sim.step(1 / 60, elapsed)
      steps++
    }

    expect(active).toBe(false)
    expect(sim.isDockSettled()).toBe(true)
    expect(settledRooms).toEqual(['ai-rag'])

    const [tx, ty] = getCameraTarget('ai-rag', sim.getMetrics())
    expect(sim.getCamera().x).toBeCloseTo(tx, 5)
    expect(sim.getCamera().y).toBeCloseTo(ty, 5)

    for (const body of sim.getBodies()) {
      const [dx, dy] = getDockedPoint(body.orderIndex, 'ai-rag', sim.getMetrics())
      expect(body.x).toBeCloseTo(dx, 5)
      expect(body.y).toBeCloseTo(dy, 5)
      expect(body.w).toBe(sim.getMetrics().dockSize)
      expect(body.h).toBe(sim.getMetrics().dockSize)
    }

    // Subsequent docked step stays asleep (0fps) and does not re-emit onSettle
    expect(sim.step(1 / 60, elapsed + 1 / 60)).toBe(false)
    expect(settledRooms).toEqual(['ai-rag'])
  })

  it('gates sizeChanged strictly to width/height/borderRadius changes (zero idle spam)', () => {
    const sim = new WorldSimulation(1280, 800)

    // Initial render states are marked dirty for first paint
    for (const rs of sim.getToyRenderStates()) {
      expect(rs.sizeChanged).toBe(true)
    }

    // Idle home frames: toys drift in position, NEVER change size/radius
    let idleDirtyCount = 0
    for (let i = 1; i <= 60; i++) {
      sim.step(1 / 60, i / 60)
      for (const rs of sim.getToyRenderStates()) {
        if (rs.sizeChanged) idleDirtyCount++
      }
    }
    expect(idleDirtyCount).toBe(0)

    // Entering a room morphs sizes -> emits sizeChanged only on frames where rounded size changes
    sim.setActiveRoom('about')
    let morphDirtyEvents = 0
    for (let i = 1; i <= 180; i++) {
      sim.step(1 / 60, 1 + i / 60)
      for (const rs of sim.getToyRenderStates()) {
        if (rs.sizeChanged) morphDirtyEvents++
      }
    }
    expect(morphDirtyEvents).toBeGreaterThan(0)

    // Once settled in dock -> zero sizeChanged emissions
    sim.step(1 / 60, 5)
    for (const rs of sim.getToyRenderStates()) {
      expect(rs.sizeChanged).toBe(false)
    }
  })

  it('handles click vs drag threshold, flick clamping to MAX_FLICK_SPEED, and cached basinRect', () => {
    const sim = new WorldSimulation(1280, 800)
    const basinRect = { left: 16, top: 82, width: 1248, height: 694 }
    sim.setBasinRect(basinRect)

    // Small movement (< DRAG_THRESHOLD_PX) is a click
    const about = sim.getBody('about')
    const startX = basinRect.left + about.x
    const startY = basinRect.top + about.y
    expect(sim.pointerDownToy('about', 1, startX, startY, 100, basinRect)).toBe(true)
    sim.pointerMoveToy('about', 1, startX + DRAG_THRESHOLD_PX - 2, startY + 1, 120)
    expect(sim.pointerUpToy('about', 1)).toEqual({ kind: 'click', id: 'about' })

    // Fast drag flick clamps velocity to MAX_FLICK_SPEED
    expect(sim.pointerDownToy('about', 2, startX, startY, 200, basinRect)).toBe(true)
    sim.pointerMoveToy('about', 2, startX + 80, startY + 20, 210)
    sim.pointerMoveToy('about', 2, startX + 260, startY + 40, 225)
    const flick = sim.pointerUpToy('about', 2)
    expect(flick.kind).toBe('flick')
    const speed = Math.hypot(flick.vx ?? 0, flick.vy ?? 0)
    expect(speed).toBeCloseTo(MAX_FLICK_SPEED, 2)

    const motion = sim.getToyMotion('about')
    expect(motion.id).toBe('about')
    expect(Math.hypot(motion.vx, motion.vy)).toBeCloseTo(MAX_FLICK_SPEED, 2)
    expect(motion.dragging).toBe(false)
  })

  it('bounces toys off basin walls with 0.58 restitution and separates pairwise overlaps', () => {
    const sim = new WorldSimulation(1280, 800)
    const m = sim.getMetrics()
    const basinRect = { left: 0, top: 0, width: m.basinW, height: m.basinH }
    sim.setBasinRect(basinRect)

    // Drag 'about' right against the left wall and flick hard leftward
    const bounds = getBasinBounds(m, sim.getBody('about').homeW, sim.getBody('about').homeH)
    sim.pointerDownToy('about', 1, sim.getBody('about').x, sim.getBody('about').y, 0, basinRect)
    sim.pointerMoveToy('about', 1, bounds.left + 15, bounds.top + 80, 20)
    sim.pointerMoveToy('about', 1, bounds.left + 1, bounds.top + 80, 35)
    const res = sim.pointerUpToy('about', 1)
    expect(res.kind).toBe('flick')
    expect(res.vx!).toBeLessThan(-100)

    // Step once -> hits left wall and rebounds rightward with positive vx
    const preVx = sim.getBody('about').vx
    sim.step(0.02, 0.02)
    const postBody = sim.getBody('about')
    expect(postBody.x).toBeGreaterThanOrEqual(bounds.left)
    expect(postBody.vx).toBeGreaterThan(0)
    // Expected bounce is roughly -preVx * exp(-2.65*0.02) * 0.58
    expect(postBody.vx).toBeCloseTo(-preVx * Math.exp(-2.65 * 0.02) * 0.58, 1)

    // Pairwise collision: drag 'about' directly on top of 'ai-rag' and release
    const ai = sim.getBody('ai-rag')
    sim.pointerDownToy('about', 9, postBody.x, postBody.y, 100, basinRect)
    sim.pointerMoveToy('about', 9, ai.x + 5, ai.y, 130)
    sim.step(1 / 60, 0.04)
    sim.pointerUpToy('about', 9, true)

    const aAfter = sim.getBody('about')
    const bAfter = sim.getBody('ai-rag')
    const ra = (aAfter.homeW + aAfter.homeH) * 0.26
    const rb = (bAfter.homeW + bAfter.homeH) * 0.26
    const minDist = ra + rb + 22
    expect(Math.hypot(bAfter.x - aAfter.x, bAfter.y - aAfter.y)).toBeGreaterThanOrEqual(
      minDist - 1,
    )
  })

  it('tracks immutable pointerSeq segments and compact vs wide drift amplitudes', () => {
    const sim = new WorldSimulation(1280, 800)
    sim.setBasinRect({ left: 0, top: 0, width: 1248, height: 694 })

    sim.pointerMoveBasin(124.8, 69.4) // enters at (0.1, 0.1)
    const g1 = sim.getGardenInput()
    expect(g1.pointerInside).toBe(true)
    expect(g1.pointerSeq).toBe(1)
    expect(g1.prevPointerNx).toBeCloseTo(0.1, 3)
    expect(g1.pointerNx).toBeCloseTo(0.1, 3)

    // Two coalesced moves before step keep unbroken segment start (0.1 -> 0.5)
    sim.pointerMoveBasin(374.4, 208.2)
    sim.pointerMoveBasin(624.0, 347.0)
    expect(g1.pointerSeq).toBe(3)
    expect(g1.prevPointerNx).toBeCloseTo(0.1, 3)
    expect(g1.pointerNx).toBeCloseTo(0.5, 3)

    sim.step(1 / 60, 1)
    const wideDriftX = Math.abs(
      sim.getToyRenderState('about').renderX - sim.getBody('about').x,
    )
    expect(wideDriftX).toBeLessThanOrEqual(3.01)

    sim.resize(390, 844)
    sim.step(1 / 60, 1.5)
    const compactDriftX = Math.abs(
      sim.getToyRenderState('about').renderX - sim.getBody('about').x,
    )
    expect(compactDriftX).toBeLessThanOrEqual(1.61)
    expect(compactDriftX).toBeGreaterThan(0)
  })
})

describe('WorldStage & TerrariumBasin accessibility and DI integration', () => {
  it('fixes nested button a11y, renders canonical ROOM_IDS order, and renders all 5 toys', () => {
    const onSelectRoom = vi.fn()
    const onGoHome = vi.fn()
    const glassLives: Array<boolean | undefined> = []

    const props = {
      lang: 'en' as const,
      resolvedTheme: 'light' as const,
      onSelectRoom,
      onGoHome,
      renderGarden: () => createElement('div', { 'data-testid': 'garden-stub' }),
      renderGlassSurface: (surfaceProps: { live?: boolean }) => {
        glassLives.push(surfaceProps.live)
        return createElement('span', { 'data-testid': 'glass-stub' })
      },
      renderSpecimen: (id: RoomId) =>
        createElement('span', { 'data-testid': `specimen-${id}` }),
      renderRoom: ({
        room,
        headingRef,
      }: {
        room: RoomId
        headingRef: (el: HTMLHeadingElement | null) => void
      }) =>
        createElement(
          'div',
          null,
          createElement('h2', { ref: headingRef, tabIndex: -1 }, room),
        ),
    }

    const { container, rerender } = render(
      createElement(WorldStage, { ...props, activeRoom: null }),
    )

    // Basin shell must never carry role="button" or tabIndex wrapping <nav>
    const shell = container.querySelector('.optical-basin-shell')!
    expect(shell.getAttribute('role')).toBeNull()
    expect(shell.getAttribute('tabindex')).toBeNull()
    expect(container.querySelector('.basin-return-hitarea')).toBeNull()

    // Stage center exposed at Home
    const stageCenter = container.querySelector('.stage-center')!
    expect(stageCenter.getAttribute('aria-hidden')).toBe('false')

    // Canonical ROOM_IDS order in DOM
    const toyItems = Array.from(container.querySelectorAll('.glass-block-item'))
    expect(toyItems.map((el) => el.className)).toEqual(
      ROOM_IDS.map((id) => expect.stringContaining(`toy-${id}`)),
    )

    // KeycapTester renders from canonical SWITCH_KEYCAPS + 4 .acrylic-screw studs
    expect(container.querySelectorAll('.pbt-keycap')).toHaveLength(SWITCH_KEYCAPS.length)
    expect(container.querySelectorAll('.acrylic-screw')).toHaveLength(4)
    expect(container.querySelectorAll('.ticket-magnet')).toHaveLength(4)
    expect(container.querySelectorAll('.gauge-screw')).toHaveLength(4)
    expect(glassLives.every((v) => v === true)).toBe(true)

    // Switch to a room -> sibling return button renders outside <nav>, stage-center hidden & inert
    rerender(createElement(WorldStage, { ...props, activeRoom: 'ai-rag' }))
    expect(shell.getAttribute('role')).toBeNull()
    expect(shell.getAttribute('tabindex')).toBeNull()

    const returnBtn = container.querySelector<HTMLButtonElement>('.basin-return-hitarea')
    expect(returnBtn).not.toBeNull()
    expect(returnBtn?.closest('nav')).toBeNull()
    fireEvent.click(returnBtn!)
    expect(onGoHome).toHaveBeenCalledTimes(1)

    expect(stageCenter.getAttribute('aria-hidden')).toBe('true')
    expect((stageCenter as HTMLElement).inert).toBe(true)

    const sections = Array.from(container.querySelectorAll<HTMLElement>('section.room'))
    expect(sections).toHaveLength(ROOM_IDS.length)
    expect(sections[0].inert).toBe(true)
    expect(sections[1].inert).toBe(false) // ai-rag is index 1
  })

  it('sleeps PaperTicketToy and AnalogGaugeToy scheduler tasks when docked or reducedMotion', () => {
    const registeredPhases: string[] = []
    const tasks = new Map<string, (ctx: { now: number; dt: number; elapsed: number; reducedMotion: boolean }) => boolean>()
    const mockScheduler = {
      register: vi.fn((task) => {
        registeredPhases.push(task.phase)
        tasks.set(task.id, task.tick)
        return () => {
          tasks.delete(task.id)
        }
      }),
      wake: vi.fn(),
      setReducedMotion: vi.fn(),
      isRunning: () => false,
      dispose: vi.fn(),
    }

    const motion = {
      id: 'order-flow' as const,
      vx: 0,
      vy: 0,
      dragging: false,
      docked: false,
    }
    const getMotion = (id: RoomId) => ({ ...motion, id })

    const Ticket = TOY_RENDERERS['order-flow']
    const Gauge = TOY_RENDERERS.analytics

    // Home normal motion: both register in 'toys' phase
    const { rerender } = render(
      createElement(
        'div',
        null,
        createElement(Ticket, {
          id: 'order-flow',
          docked: false,
          reducedMotion: false,
          getMotion,
          scheduler: mockScheduler,
        }),
        createElement(Gauge, {
          id: 'analytics',
          docked: false,
          reducedMotion: false,
          getMotion,
          scheduler: mockScheduler,
        }),
      ),
    )

    expect(registeredPhases).toEqual(['toys', 'toys'])
    expect(tasks.size).toBe(2)

    // PaperTicketToy returns false immediately when resting (vx=vy=0) so scheduler can sleep
    const ticketTick = tasks.get('toy:order-flow:parallax')!
    expect(ticketTick({ now: 16, dt: 0.016, elapsed: 0.016, reducedMotion: false })).toBe(false)

    // AnalogGaugeToy returns true while oscillating at Home
    const gaugeTick = tasks.get('toy:analytics:gauge')!
    expect(gaugeTick({ now: 16, dt: 0.016, elapsed: 0.016, reducedMotion: false })).toBe(true)

    // Docking unregisters both tasks cleanly (0fps sleep)
    rerender(
      createElement(
        'div',
        null,
        createElement(Ticket, {
          id: 'order-flow',
          docked: true,
          reducedMotion: false,
          getMotion,
          scheduler: mockScheduler,
        }),
        createElement(Gauge, {
          id: 'analytics',
          docked: true,
          reducedMotion: false,
          getMotion,
          scheduler: mockScheduler,
        }),
      ),
    )
    expect(tasks.size).toBe(0)
  })

  it('hides DockPeekCard in compact mode and renders clamped preview in desktop mode', () => {
    const peek = {
      id: 'analytics' as const,
      x: 420,
      y: 260,
      basinLeft: 100,
      basinRight: 1180,
      basinTop: 680,
      basinBottom: 780,
      visible: true,
    }

    const { container, rerender } = render(
      createElement(DockPeekCard, {
        peek,
        activeRoom: 'about',
        compact: true,
        viewportW: 390,
        viewportH: 844,
        lang: 'en',
        renderSpecimen: (id) => createElement('span', null, id),
      }),
    )
    expect(container.querySelector('.peek')).toBeNull()

    rerender(
      createElement(DockPeekCard, {
        peek,
        activeRoom: 'about',
        compact: false,
        viewportW: 1280,
        viewportH: 800,
        lang: 'zh',
        renderSpecimen: (id) => createElement('span', null, id),
      }),
    )
    const card = container.querySelector<HTMLElement>('.peek')
    expect(card).not.toBeNull()
    expect(card?.classList.contains('on')).toBe(true)
    expect(card?.dataset.side).toBe('top')
    expect(card?.textContent).toContain('数据分析')
  })

  it('applies cursor liquid wake and return-to-home spring cleanly', () => {
    const sim = new WorldSimulation(1280, 800)
    const m = sim.getMetrics()
    sim.setBasinRect({ left: 0, top: 0, width: m.basinW, height: m.basinH })

    // Cursor brisk swipe next to 'about' nudges its velocity via liquid wake
    const about = sim.getBody('about')
    const baseVx = about.vx
    sim.pointerMoveBasin(about.x - 105, about.y)
    sim.pointerMoveBasin(about.x - 65, about.y) // dx=40 -> vx=1600 > 180, dist=65 in (55, 165)
    sim.step(0.03, 0.03)
    expect(sim.getBody('about').vx).toBeGreaterThan(baseVx)

    // Displace 'about' then triggerReturnHome -> converges back to exact home point
    sim.pointerDownToy('about', 1, about.x, about.y, 0)
    sim.pointerMoveToy('about', 1, about.x + 120, about.y + 80, 30)
    sim.pointerUpToy('about', 1, true)
    sim.triggerReturnHome()
    expect(sim.getPhase()).toBe('returning')

    let t = 0.016
    for (let i = 0; i < 200 && sim.getPhase() === 'returning'; i++) {
      t += 1 / 60
      sim.step(1 / 60, t)
    }
    expect(sim.getPhase()).toBe('home')
    expect(sim.getBody('about').x).toBeCloseTo(about.homeX, 1)
    expect(sim.getBody('about').y).toBeCloseTo(about.homeY, 1)
  })
})
