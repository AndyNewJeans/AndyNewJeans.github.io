import { createElement } from 'react'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ROOM_IDS, ROOM_REGISTRY, type RoomId } from '@/domain'
import {
  DRAG_THRESHOLD_PX,
  FrameScheduler,
  CUP_RADIUS,
  WorldSimulation,
  computeBasinRect,
  computeMetrics,
  computePeekPosition,
  computeRoomRects,
  getCameraTarget,
  getDockedPoint,
  getCharmHome,
  type FramePhase,
} from '@/engine'
import { WorldStage } from '@/features/world'

vi.mock('@/adapters/GlassPane', () => ({ GlassPane: () => null }))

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
      basinRadius: 26,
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
      basinRadius: 26,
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
    expect(getCameraTarget('agents', wide)).toEqual([1280 - 133 + 1248 * 0.5, 400])
    expect(getCameraTarget('operations', wide)).toEqual(getCameraTarget('agents', wide))
    expect(getCameraTarget('plotline', wide)).toEqual([133 - 1248 * 0.5, 400])

    const compact = computeMetrics(390, 844)
    const expectedTop: [number, number] = [195, 844 - 82 + 766 * 0.5 - 16]
    for (const id of ROOM_IDS) {
      expect(getCameraTarget(id, compact)).toEqual(expectedTop)
    }
  })

  it('keeps the full charm inside the glass and lays out symmetric getDockedPoint slots', () => {
    const wide = computeMetrics(1280, 800)
    const compact = computeMetrics(390, 844)

    for (const m of [wide, compact]) {
      for (const id of ROOM_IDS) {
        const { x: hx, y: hy, bounds, size } = getCharmHome(id, m)
        expect(size).toBeGreaterThanOrEqual(44)
        expect(hy + size / 2 + 18).toBeLessThanOrEqual(m.basinH)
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
    expect(getDockedPoint(2, 'agents', wide)).toEqual([wide.dockV * 0.5, wide.basinH * 0.5])
    expect(getDockedPoint(2, 'plotline', wide)).toEqual([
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
    expect(rects['agents'].left + rects['agents'].width).toBeCloseTo(
      basin.left - wide.rimGap,
      5,
    )
    expect(rects['operations']).toEqual(rects['agents'])
    expect(rects.plotline.left).toBeCloseTo(basin.left + basin.width + wide.rimGap, 5)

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
    expect(topPeek.width).toBe(244)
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

    scheduler.register('webgl', () => {
      order.push('webgl')
      return false
    })
    scheduler.register('dom', () => {
      order.push('dom')
      return false
    })
    scheduler.register('physics', () => {
      order.push('physics')
      return keepAwake
    })

    expect(scheduler.isRunning()).toBe(true)
    expect(clock.pendingCount()).toBe(1)

    clock.flushFrame(1000)
    expect(order).toEqual(['physics', 'dom', 'webgl'])
    expect(scheduler.isRunning()).toBe(true)

    order.length = 0
    keepAwake = false
    clock.flushFrame(1016)
    expect(order).toEqual(['physics', 'dom', 'webgl'])
    expect(scheduler.isRunning()).toBe(false)
    expect(clock.pendingCount()).toBe(0)

    // Waking after a 60s sleep resets lastTime so dt never spikes
    let resumeDt = -1
    scheduler.register('physics', (ctx) => {
      resumeDt = ctx.dt
      return false
    })
    expect(scheduler.isRunning()).toBe(true)
    clock.flushFrame(61_016)
    expect(resumeDt).toBeCloseTo(1 / 60, 4)
    expect(scheduler.isRunning()).toBe(false)

    scheduler.dispose()
  })

  it('runs only the glass while rain is active and paints the world first on input', () => {
    const clock = createManualClock()
    const scheduler = new FrameScheduler(clock)
    const order: FramePhase[] = []
    scheduler.register('physics', () => { order.push('physics'); return false })
    scheduler.register('dom', () => { order.push('dom'); return false })
    scheduler.register('webgl', () => { order.push('webgl'); return true })
    clock.flushFrame(1000)
    expect(order).toEqual(['physics', 'dom', 'webgl'])
    order.length = 0
    for (let i = 1; i <= 60; i++) clock.flushFrame(1000 + i * 16)
    expect(order).toEqual(Array(60).fill('webgl'))
    order.length = 0
    scheduler.wake()
    scheduler.wake('webgl')
    expect(clock.pendingCount()).toBe(1)
    clock.flushFrame(2000)
    expect(order).toEqual(['physics', 'dom', 'webgl'])
    scheduler.dispose()
  })

  it('keeps a wake during a frame and releases the last subscription even after replacement', () => {
    const clock = createManualClock()
    const scheduler = new FrameScheduler(clock)
    const draws: string[] = []
    const unsubscribe = scheduler.register('dom', () => {
      draws.push('first')
      scheduler.wake()
      return false
    })
    clock.flushFrame(100)
    expect(clock.pendingCount()).toBe(1)
    const off = scheduler.register('dom', () => { draws.push('replacement'); return false })
    unsubscribe()
    clock.flushFrame(120)
    expect(draws).toEqual(['first', 'replacement'])
    expect(clock.pendingCount()).toBe(0)
    scheduler.wake()
    off()
    expect(clock.pendingCount()).toBe(0)
    scheduler.wake()
    expect(clock.pendingCount()).toBe(0)
  })

  it('clamps dt to [0.001, 0.04], resumes with a nominal frame, and pauses on document.hidden', () => {
    const clock = createManualClock()
    const scheduler = new FrameScheduler({
      requestFrame: clock.requestFrame,
      cancelFrame: clock.cancelFrame,
      isHidden: clock.isHidden,
    })

    const samples: number[] = []
    scheduler.register('physics', (ctx) => {
      samples.push(ctx.dt)
      return true
    })

    clock.flushFrame(1000)
    clock.flushFrame(1000.1) // 0.0001s -> clamped to 0.001
    clock.flushFrame(6000.1) // 5s -> clamped to 0.04

    expect(samples[1]).toBeCloseTo(0.001, 6)
    expect(samples[2]).toBeCloseTo(0.04, 6)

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
    expect(samples[3]).toBeCloseTo(1 / 60, 4)

    scheduler.dispose()
    scheduler.wake()
    expect(scheduler.isRunning()).toBe(false)
  })
})

describe('WorldSimulation', () => {
  it('orders bodies by ROOM_IDS and keeps the suction centers aligned with their hinges', () => {
    const sim = new WorldSimulation(1280, 800)
    expect(sim.getBodies().map((b) => b.id)).toEqual([...ROOM_IDS])

    for (const id of ROOM_IDS) {
      const body = sim.getBody(id)
      const cup = sim.getPaneInput().cups[body.orderIndex]!
      expect(cup.x).toBeCloseTo(body.x)
      expect(cup.y).toBeCloseTo(body.y - body.size / 2 + body.size * CUP_RADIUS)
      expect(cup.radius).toBeCloseTo(body.size * CUP_RADIUS)
      expect(body.ring).toBe(0)
      expect(body.face).toBe(0)
    }

    const pane = sim.getPaneInput()
    expect(pane.cups.map((t) => t.id)).toEqual([...ROOM_IDS])
    expect(pane.cups.every(toy => !toy.dragging)).toBe(true)
  })

  it('converges camera & docked toys deterministically, fires onSettle once, and sleeps at 0fps', () => {
    const settledRooms: RoomId[] = []
    const sim = new WorldSimulation(1280, 800)
    sim.setOnSettle(room => settledRooms.push(room))

    sim.setActiveRoom('agents')
    expect(sim.getPhase()).toBe('docked')

    let active = true
    let steps = 0
    while (active && steps < 300) {
      active = sim.step(1 / 60)
      steps++
    }

    expect(active).toBe(false)
    expect(settledRooms).toEqual(['agents'])

    const [tx, ty] = getCameraTarget('agents', sim.getMetrics())
    expect(sim.getCamera().x).toBeCloseTo(tx, 5)
    expect(sim.getCamera().y).toBeCloseTo(ty, 5)

    for (const body of sim.getBodies()) {
      const [dx, dy] = getDockedPoint(body.orderIndex, 'agents', sim.getMetrics())
      expect(body.x).toBeCloseTo(dx, 5)
      expect(body.y).toBeCloseTo(dy, 5)
      expect(body.size).toBe(sim.getMetrics().dockSize)
    }

    // Subsequent docked step stays asleep (0fps) and does not re-emit onSettle
    expect(sim.step(1 / 60)).toBe(false)
    expect(settledRooms).toEqual(['agents'])
  })

  it('distinguishes a click from static grip and sliding friction', () => {
    const sim = new WorldSimulation(1280, 800)
    const rect = { left: 16, top: 82, width: 1248, height: 694 }
    const body = sim.getBody('about')
    const x = rect.left + body.x
    const y = rect.top + body.y
    expect(sim.pointerDown('about', 1, x, y)).toBe(true)
    sim.pointerMove('about', 1, x + DRAG_THRESHOLD_PX - 2, y + 1)
    expect(sim.pointerUp('about', 1)).toEqual({ kind: 'click', id: 'about' })
    expect(sim.pointerDown('about', 2, x, y)).toBe(true)
    sim.pointerMove('about', 2, x + 7, y)
    sim.step(1 / 60)
    expect(body.x).toBe(body.home.x)
    sim.pointerMove('about', 2, x + 140, y)
    sim.step(1 / 60)
    expect(body.x).toBeGreaterThan(body.home.x)
    expect(body.x).toBeLessThan(body.home.x + 45)
    for (let i = 0; i < 50; i++) sim.step(1 / 60)
    expect(Math.abs(body.home.x + 140 - body.x)).toBeLessThan(3)
    expect(sim.pointerUp('about', 2)).toEqual({ kind: 'placed', id: 'about' })
  })

  it('peels from the leading edge, holds clear, then compresses and reseals in place', () => {
    const sim = new WorldSimulation(1280, 800)
    const body = sim.getBody('plotline')
    const cup = sim.getPaneInput().cups[body.orderIndex]!
    const radius = cup.radius
    sim.pointerDown('plotline', 1, body.x, body.y)
    sim.step(1 / 60)
    expect([body.lift, cup.radius]).toEqual([0, radius])
    sim.pointerMove('plotline', 1, body.x - 110, body.y - 45)
    sim.step(1 / 60)
    expect(body.lift).toBeGreaterThan(0)
    expect(cup.radius).toBeLessThan(radius)
    expect(cup.x).toBeGreaterThan(body.x)
    for (let i = 0; i < 90; i++) sim.step(1 / 60)
    expect(body.lift).toBe(1)
    expect(cup.radius).toBe(0)
    const { x, y } = body
    sim.pointerUp('plotline', 1)
    let compressed = false
    for (let i = 0; i < 60; i++) {
      sim.step(1 / 60)
      if (body.lift < 0 && cup.radius > radius) compressed = true
      expect([body.x, body.y]).toEqual([x, y])
    }
    expect(compressed).toBe(true)
    expect([body.lift, cup.radius]).toEqual([0, radius])
  })

  it('keeps the initial grip while the hanging parts react to changes of direction', () => {
    const sim = new WorldSimulation(1280, 800)
    const body = sim.getBody('about')
    const { x, y } = body
    sim.pointerDown('about', 1, x, y)
    sim.pointerMove('about', 1, x + 120, y)
    for (let i = 0; i < 90; i++) sim.step(1 / 60)
    expect([body.peelX, body.peelY, body.lift]).toEqual([1, 0, 1])
    const heldX = body.x
    sim.pointerMove('about', 1, x, y + 50)
    for (let i = 0; i < 6; i++) sim.step(1 / 60)
    expect(body.x).toBeLessThan(heldX)
    expect([body.peelX, body.peelY, body.lift]).toEqual([1, 0, 1])
    expect(body.ring).not.toBeCloseTo(body.face, 3)
    sim.pointerUp('about', 1)
    for (let i = 0; i < 60; i++) sim.step(1 / 60)
    expect([body.peelX, body.peelY, body.lift]).toEqual([0, 0, 0])
    sim.pointerDown('about', 2, body.x, body.y)
    sim.pointerMove('about', 2, body.x, body.y + 50)
    sim.step(1 / 60)
    expect([body.peelX, body.peelY]).toEqual([0, 1])
  })

  it('reseats a cancelled vertical pull and clears motion on navigation', () => {
    const sim = new WorldSimulation(390, 844)
    const body = sim.getBody('about')
    sim.pointerDown('about', 8, body.x, body.y)
    sim.pointerMove('about', 8, body.x, body.y + 85)
    for (let i = 0; i < 7; i++) sim.step(1 / 60)
    expect(body.lift).toBeGreaterThan(0.8)
    expect(Math.abs(body.ring)).toBeGreaterThan(0.001)
    expect(sim.cancelDrag('about', 8)).toBe(true)
    expect(body.pickedUp).toBe(false)
    sim.setActiveRoom('agents')
    sim.step(1 / 60)
    expect([body.lift, body.ring, body.face]).toEqual([0, 0, 0])
  })

  it.each([30, 60, 120])('swings both hinges independently at %i Hz with no cup drift', fps => {
    const sim = new WorldSimulation(1280, 800)
    const body = sim.getBody('about')
    sim.pointerDown('about', 1, body.x, body.y)
    sim.pointerMove('about', 1, body.x + 190, body.y)
    for (let i = 0; i < Math.ceil(fps / 10); i++) sim.step(1 / fps)
    expect(body.x).toBeGreaterThan(body.home.x)
    expect(body.ring).not.toBeCloseTo(body.face, 3)
    sim.pointerUp('about', 1)
    const { x, y } = body
    const ring: number[] = []
    const face: number[] = []
    for (let i = 0; i < fps * 3; i++) {
      sim.step(1 / fps)
      ring.push(body.ring)
      face.push(body.face)
      expect([body.x, body.y]).toEqual([x, y])
    }
    for (const angles of [ring, face]) {
      expect(Math.min(...angles)).toBeLessThan(-0.01)
      expect(Math.max(...angles)).toBeGreaterThan(0.01)
      expect(angles.at(-1)).toBe(0)
    }
    expect(sim.step(1 / fps)).toBe(false)
  })

  it('respects the basin rim and cannot push another cup out of its spot', () => {
    const sim = new WorldSimulation(1280, 800)
    const body = sim.getBody('about')
    const bounds = body.home.bounds
    const neighbor = sim.getBody('agents')
    const { x, y } = neighbor
    sim.pointerDown('about', 1, body.x, body.y)
    sim.pointerMove('about', 1, -500, -500)
    for (let i = 0; i < 60; i++) sim.step(1 / 60)
    expect(body.x).toBeGreaterThanOrEqual(bounds.left)
    expect(body.x).toBeLessThan(bounds.left + 3)
    expect(body.y).toBeGreaterThanOrEqual(bounds.top)
    sim.pointerMove('about', 1, x, y)
    for (let i = 0; i < 60; i++) sim.step(1 / 60)
    sim.pointerUp('about', 1)
    expect([neighbor.x, neighbor.y]).toEqual([x, y])
    expect(Math.hypot(body.x - x, body.y - y)).toBeGreaterThan(body.size * 0.7)
  })

  it('keeps manually placed cups draggable when their anchors change on resize', () => {
    const sim = new WorldSimulation(1280, 800, { reducedMotion: true })
    const move = (id: RoomId, dx: number, dy: number) => {
      const { x, y } = sim.getBody(id)
      sim.pointerDown(id, 1, x, y)
      sim.pointerMove(id, 1, x + dx, y + dy)
      sim.step(1 / 60)
      sim.pointerUp(id, 1)
    }
    // This desktop offset would place About directly over Stack in portrait.
    move('about', 575, 0)
    move('agents', 0, -32)
    const about = sim.getBody('about')
    const agents = sim.getBody('agents')
    expect(about.x - about.home.x).toBeCloseTo(575)
    sim.resize(390, 844)
    expect(about.x).toBe(about.home.x)
    expect(agents.y).toBeLessThan(agents.home.y)
    move('about', 42, 14)
    expect(about.x - about.home.x).toBeCloseTo(42)
  })

  it('keeps all five resting charms at their anchors across responsive resizes', () => {
    const sim = new WorldSimulation(1360, 850)
    for (const [width, height] of [[390,844],[320,568],[960,600],[1280,800]] as const) {
      const m = sim.resize(width,height)
      for (const id of ROOM_IDS) {
        const body = sim.getBody(id)
        const { x, y } = getCharmHome(id, m)
        expect([body.x, body.y]).toEqual([x, y])
        expect(body.size).toBeGreaterThanOrEqual(44)
      }
    }
  })

  it('disables suspension on a reduced motion change and hides cup optics in the dock', () => {
    const sim = new WorldSimulation(390, 844)
    const body = sim.getBody('plotline')
    sim.pointerDown('plotline', 1, body.x, body.y)
    sim.pointerMove('plotline', 1, body.x + 48, body.y)
    sim.step(1 / 60)
    expect(body.ring).not.toBe(0)
    sim.setReducedMotion(true)
    sim.step(1 / 60)
    expect([body.lift, body.ring, body.face]).toEqual([0, 0, 0])
    sim.setActiveRoom('plotline')
    sim.step(1 / 60)
    expect(sim.getPaneInput().cups.every(cup => !cup.radius)).toBe(true)
  })
})

describe('WorldStage and basin accessibility', () => {
  it('fixes nested button a11y, renders canonical ROOM_IDS order, and renders all 5 toys', () => {
    const onSelectRoom = vi.fn()
    const onGoHome = vi.fn()

    const props = {
      lang: 'en' as const,
      resolvedTheme: 'light' as const,
      onSelectRoom,
      onGoHome,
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

    for (const id of ROOM_IDS) {
      const button = container.querySelector(`.toy-${id} button`)!
      expect(button.querySelector('.charm-face')?.getAttribute('src')).toBe('/charms/' + id + '.webp')
      expect(button.querySelector('.charm-ring')).not.toBeNull()
      expect(button.querySelector('.charm-cup')).not.toBeNull()
      expect(button.getAttribute('aria-label')).toContain(ROOM_REGISTRY[id].label.en)
    }
    expect(container.querySelectorAll('.is-home .window-charm')).toHaveLength(5)

    // Switch to a room -> sibling return button renders outside <nav>, stage-center hidden & inert
    rerender(createElement(WorldStage, { ...props, activeRoom: 'agents' }))
    expect(shell.getAttribute('role')).toBeNull()
    expect(shell.getAttribute('tabindex')).toBeNull()

    const returnBtn = container.querySelector<HTMLButtonElement>('.basin-return-hitarea')
    expect(returnBtn).not.toBeNull()
    expect(returnBtn?.closest('nav')).toBeNull()
    fireEvent.click(returnBtn!)
    expect(onGoHome).toHaveBeenCalledTimes(1)

    expect(container.querySelectorAll('.is-docked .window-charm')).toHaveLength(5)
    expect(stageCenter.getAttribute('aria-hidden')).toBe('true')
    expect((stageCenter as HTMLElement).inert).toBe(true)

    const sections = Array.from(container.querySelectorAll<HTMLElement>('section.room'))
    expect(sections).toHaveLength(ROOM_IDS.length)
    expect(sections[0]?.inert).toBe(true)
    expect(sections[1]?.inert).toBe(false) // agents is index 1
  })

  it.each([[1360,850],[390,844],[844,390],[320,658]])(
    'follows the grab point within the sliding tolerance on a %i x %i basin', (w,h) => {
      const sim = new WorldSimulation(w, h)
      const m = sim.getMetrics()
      const rect = {left: 12, top: 55, width: m.basinW, height: m.basinH}
      const agent = sim.getBody('agents')
      sim.pointerDown('agents', 1, rect.left + agent.x + 6, rect.top + agent.y - 8)
      sim.pointerMove('agents', 1, rect.left + rect.width/2 + 6, rect.top + rect.height/2 - 8)
      for (let i = 1; i <= 60; i++) sim.step(1/60)
      const toy = sim.getBody('agents')
      expect(Math.hypot(toy.x - rect.width / 2, toy.y - rect.height / 2)).toBeLessThan(3)
    },
  )

  it('keeps charms anchored at rest and springs back home after a drag', () => {
    const sim = new WorldSimulation(1280, 800)
    const about = sim.getBody('about')
    for (let i = 1; i <= 60; i++) sim.step(1 / 60)
    for (const body of sim.getBodies()) {
      expect([body.x, body.y]).toEqual([body.home.x, body.home.y])
    }

    // Displace 'about' then triggerReturnHome -> converges back to exact home point
    sim.pointerDown('about', 1, about.x, about.y)
    sim.pointerMove('about', 1, about.x + 120, about.y + 80)
    sim.step(1 / 60)
    expect(about.x).not.toBe(about.home.x)
    sim.cancelDrag('about', 1)
    sim.triggerReturnHome()
    expect(sim.getPhase()).toBe('returning')

    for (let i = 0; i < 200 && sim.getPhase() === 'returning'; i++) {
      sim.step(1 / 60)
    }
    expect(sim.getPhase()).toBe('home')
    expect(sim.getBody('about').x).toBeCloseTo(about.home.x, 1)
    expect(sim.getBody('about').y).toBeCloseTo(about.home.y, 1)
  })
})
