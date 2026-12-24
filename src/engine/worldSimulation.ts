import { WorldCamera, type CameraState } from './camera'
import { ToyGestures, type BasinViewportRect, type ToyPointerUpResult } from './gestures'
import { resizeBody, stepDockedToys, stepFreeToys } from './physics'
import { ROOM_IDS, ROOM_REGISTRY, type RoomId } from '@/domain'
import {
  computeMetrics,
  computeToyBorderRadius,
  getDockedPoint,
  getHomePoint,
  getToyShape,
} from './layout'
import type {
  BasinPointerState,
  PaneFrameInput,
  PaneToyEmitter,
  LayoutMetrics,
  ToyBody,
  ToyMotionSnapshot,
  WorldPhase,
} from './types'

const POINTER_MOVE_EPS = 0.0005
const WIDE_DRIFT_AMP = 3.0
const COMPACT_DRIFT_AMP = 1.6

export interface ToyRenderState {
  readonly id: RoomId
  renderX: number
  renderY: number
  width: number
  height: number
  borderRadius: number
  overCenter: boolean
  docked: boolean
  sizeChanged: boolean
}

export interface WorldSimulationOptions {
  readonly initialRoom?: RoomId | null
  readonly reducedMotion?: boolean
  readonly onSettle?: (room: RoomId) => void
}

interface MutableToyMotion {
  readonly id: RoomId
  vx: number
  vy: number
  dragging: boolean
  docked: boolean
}

export class WorldSimulation {
  private metrics: LayoutMetrics
  private activeRoom: RoomId | null
  private reducedMotion: boolean
  private onSettleCallback: ((room: RoomId) => void) | undefined
  private settleEmittedForRoom: RoomId | null

  private readonly camera: WorldCamera
  private readonly bodies: ToyBody[]
  private readonly bodyById: Record<RoomId, ToyBody>
  private readonly motionById: Record<RoomId, MutableToyMotion>
  private readonly renderStates: ToyRenderState[]
  private readonly renderStateById: Record<RoomId, ToyRenderState>
  private readonly paneInput: PaneFrameInput
  private readonly pointerState: BasinPointerState = {
    nx: 0.5,
    ny: 0.5,
    inside: false,
  }

  private basinRect: BasinViewportRect
  private readonly gestures = new ToyGestures()
  private returning = false
  private dockSettled = false
  private headlineOpacity: number
  private driftWeight = 1

  constructor(w: number, h: number, options: WorldSimulationOptions = {}) {
    this.metrics = computeMetrics(w, h)
    this.activeRoom = options.initialRoom ?? null
    this.reducedMotion = options.reducedMotion ?? false
    this.onSettleCallback = options.onSettle
    this.settleEmittedForRoom = this.activeRoom
    this.basinRect = {
      left: 0,
      top: 0,
      width: this.metrics.basinW,
      height: this.metrics.basinH,
    }

    this.camera = new WorldCamera(this.activeRoom, this.metrics)
    this.headlineOpacity = this.camera.headlineOpacity(this.metrics)

    const isDocked = this.activeRoom !== null
    this.dockSettled = isDocked

    const bodyById = {} as Record<RoomId, ToyBody>
    const motionById = {} as Record<RoomId, MutableToyMotion>
    const renderStateById = {} as Record<RoomId, ToyRenderState>
    const paneToys: PaneToyEmitter[] = []

    this.bodies = ROOM_IDS.map((id, orderIndex) => {
      const toySpec = ROOM_REGISTRY[id].toy
      const shape = getToyShape(id, this.metrics)
      const [hx, hy] = getHomePoint(id, this.metrics)
      const [ix, iy] =
        this.activeRoom !== null
          ? getDockedPoint(orderIndex, this.activeRoom, this.metrics)
          : [hx, hy]
      const w0 = isDocked ? this.metrics.dockSize : shape.w
      const h0 = isDocked ? this.metrics.dockSize : shape.h

      const body: ToyBody = {
        id,
        orderIndex,
        x: ix,
        y: iy,
        vx: 0,
        vy: 0,
        w: w0,
        h: h0,
        homeW: shape.w,
        homeH: shape.h,
        homeRadius: shape.radius,
        homeX: hx,
        homeY: hy,
        phase: toySpec.driftPhase,
        speed: toySpec.driftSpeed,
        dragging: false,
      }
      bodyById[id] = body
      motionById[id] = { id, vx: 0, vy: 0, dragging: false, docked: isDocked }

      const pw = Math.round(w0)
      const ph = Math.round(h0)
      const borderRadius = computeToyBorderRadius(id, pw, ph, shape.radius, isDocked)

      renderStateById[id] = {
        id,
        renderX: ix,
        renderY: iy,
        width: pw,
        height: ph,
        borderRadius,
        overCenter: this.computeOverCenter(ix, iy, isDocked),
        docked: isDocked,
        sizeChanged: true,
      }

      paneToys.push({
        id,
        nx: ix / Math.max(1, this.metrics.basinW),
        ny: iy / Math.max(1, this.metrics.basinH),
        rx: (w0 * 0.56) / Math.max(1, this.metrics.basinW),
        ry: (h0 * 0.56) / Math.max(1, this.metrics.basinH),
        dragging: false,
      })

      return body
    })

    this.bodyById = bodyById
    this.motionById = motionById
    this.renderStateById = renderStateById
    this.renderStates = ROOM_IDS.map((id) => renderStateById[id])
    this.paneInput = {
      basinWidth: this.basinRect.width,
      basinHeight: this.basinRect.height,
      toys: paneToys,
    }
  }

  setOnSettle(callback: ((room: RoomId) => void) | undefined): void {
    this.onSettleCallback = callback
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced
  }

  setBasinRect(rect: BasinViewportRect): void {
    this.basinRect = {
      left: rect.left,
      top: rect.top,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    }
    this.paneInput.basinWidth = this.basinRect.width
    this.paneInput.basinHeight = this.basinRect.height
  }

  setActiveRoom(room: RoomId | null): void {
    if (this.activeRoom === room) return
    this.activeRoom = room
    this.returning = room === null
    this.settleEmittedForRoom = null
    this.dockSettled = false
    this.cancelDrag()
    this.camera.navigate(room, this.metrics)
  }

  triggerReturnHome(): void {
    if (this.activeRoom === null) {
      this.returning = true
    }
  }

  resize(w: number, h: number): LayoutMetrics {
    const previous = this.metrics
    const m = computeMetrics(w, h)
    this.metrics = m
    this.setBasinRect({
      left: this.basinRect.left,
      top: this.basinRect.top,
      width: m.basinW,
      height: m.basinH,
    })

    this.camera.resize(this.activeRoom, m, this.reducedMotion)
    const isDocked = this.activeRoom !== null
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i]
      if (!b) continue
      resizeBody(b, previous, m, this.activeRoom)
      this.syncSingleToyOutputs(i, b, b.x, b.y, isDocked)
    }

    this.headlineOpacity = this.camera.headlineOpacity(this.metrics)
    this.dockSettled = isDocked && this.camera.state.settled
    return m
  }

  pointerMoveBasin(clientX: number, clientY: number): boolean {
    const rect = this.basinRect
    const x = clientX - rect.left
    const y = clientY - rect.top

    const nx = Math.max(0, Math.min(1, x / Math.max(1, rect.width)))
    const ny = Math.max(0, Math.min(1, y / Math.max(1, rect.height)))
    const p = this.pointerState
    const changed =
      !p.inside ||
      Math.abs(nx - p.nx) > POINTER_MOVE_EPS ||
      Math.abs(ny - p.ny) > POINTER_MOVE_EPS
    if (!changed) return false

    p.nx = nx
    p.ny = ny
    p.inside = true
    return this.activeRoom === null && !this.reducedMotion
  }

  pointerLeaveBasin(): boolean {
    if (!this.pointerState.inside) return false
    this.pointerState.inside = false
    return this.activeRoom === null && !this.reducedMotion
  }

  getDraggingId(): RoomId | null {
    return this.gestures.owner
  }

  cancelDrag(id?: RoomId, pointerId?: number): boolean {
    const owner = id ?? this.gestures.owner
    if (!owner || this.gestures.release(owner, pointerId, true).kind !== 'cancelled') return false
    this.syncMotion(this.bodyById[owner])
    return true
  }

  pointerDownToy(
    id: RoomId,
    pointerId: number,
    clientX: number,
    clientY: number,
    timeStamp: number,
    basinRect?: BasinViewportRect,
  ): boolean {
    if (this.activeRoom !== null) return false
    const body = this.bodyById[id]
    if (!this.gestures.start(body, pointerId, clientX, clientY, timeStamp, basinRect ?? this.basinRect)) {
      return false
    }
    if (basinRect) this.setBasinRect(basinRect)
    this.returning = false
    this.syncMotion(body)
    return true
  }

  pointerMoveToy(
    id: RoomId,
    pointerId: number,
    clientX: number,
    clientY: number,
    timeStamp: number,
  ): boolean {
    const moved = this.gestures.move(
      id, pointerId, clientX, clientY, timeStamp, this.basinRect, this.metrics,
    )
    if (moved) this.syncMotion(this.bodyById[id])
    return moved
  }

  pointerUpToy(
    id: RoomId,
    pointerId: number,
    cancelled = false,
    releasedAt?: number,
  ): ToyPointerUpResult {
    const result = this.gestures.release(id, pointerId, cancelled, releasedAt)
    if (result.kind !== 'noop') this.syncMotion(this.bodyById[id])
    return result
  }

  step(dt: number, elapsed: number): boolean {
    const safeDt = Math.min(0.04, Math.max(0.001, dt))

    const room = this.activeRoom
    const camMoving = this.camera.step(safeDt, this.reducedMotion)
    const targetDrift = this.pointerState.inside ? 0 : 1
    this.driftWeight += (targetDrift - this.driftWeight) * (1 - Math.exp(-14 * safeDt))
    if (Math.abs(targetDrift - this.driftWeight) < 0.001) this.driftWeight = targetDrift
    this.headlineOpacity = this.camera.headlineOpacity(this.metrics)

    if (room !== null && this.camera.state.settled && this.settleEmittedForRoom !== room) {
      this.settleEmittedForRoom = room
      this.onSettleCallback?.(room)
    }

    let anyToyActive: boolean
    if (room !== null) {
      anyToyActive = stepDockedToys(this.bodies, room, this.metrics, safeDt, this.reducedMotion)
      this.dockSettled = !camMoving && !anyToyActive
    } else {
      const free = stepFreeToys(this.bodies, this.metrics, safeDt, this.reducedMotion, this.returning)
      this.returning = free.returning
      anyToyActive = free.moving
    }

    const anyDrift = this.syncAllToyOutputs(elapsed, room !== null)
    return camMoving || anyToyActive || anyDrift
  }

  getMetrics(): LayoutMetrics {
    return this.metrics
  }

  getPhase(): WorldPhase {
    if (this.activeRoom !== null) return 'docked'
    return this.returning ? 'returning' : 'home'
  }

  getCamera(): Readonly<CameraState> {
    return this.camera.state
  }

  getHeadlineOpacity(): number {
    return this.headlineOpacity
  }

  isDockSettled(): boolean {
    return this.dockSettled
  }

  getBody(id: RoomId): Readonly<ToyBody> {
    return this.bodyById[id]
  }

  getBodies(): readonly Readonly<ToyBody>[] {
    return this.bodies
  }

  getToyMotion(id: RoomId): ToyMotionSnapshot {
    return this.motionById[id]
  }

  getToyRenderState(id: RoomId): Readonly<ToyRenderState> {
    return this.renderStateById[id]
  }

  getToyRenderStates(): readonly Readonly<ToyRenderState>[] {
    return this.renderStates
  }

  getPaneInput(): PaneFrameInput {
    return this.paneInput
  }

  getPointerState(): Readonly<BasinPointerState> {
    return this.pointerState
  }

  // Input can arrive between frames. Publish the same motion to both consumers immediately.
  private syncMotion(b: ToyBody): void {
    const motion = this.motionById[b.id]
    motion.vx = b.vx
    motion.vy = b.vy
    motion.dragging = b.dragging
    motion.docked = this.activeRoom !== null
    const emitter = this.paneInput.toys[b.orderIndex]
    if (emitter) emitter.dragging = b.dragging
  }

  private syncAllToyOutputs(elapsed: number, isDocked: boolean): boolean {
    const baseDrift = this.driftWeight * (this.metrics.compact ? COMPACT_DRIFT_AMP : WIDE_DRIFT_AMP)
    let anyDrift = false

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i]
      if (!b) continue
      const speedMag = Math.hypot(b.vx, b.vy)
      const driftAmp =
        this.reducedMotion || isDocked || b.dragging || this.returning
          ? 0
          : Math.max(0, 1 - speedMag / 160) * baseDrift
      if (driftAmp > 0.001) anyDrift = true

      const driftX = driftAmp > 0 ? Math.sin(elapsed * b.speed + b.phase) * driftAmp : 0
      const driftY =
        driftAmp > 0 ? Math.cos(elapsed * (b.speed * 0.84) + b.phase * 1.25) * driftAmp : 0
      this.syncSingleToyOutputs(i, b, b.x + driftX, b.y + driftY, isDocked)
    }

    return anyDrift
  }

  private computeOverCenter(x: number, y: number, docked: boolean): boolean {
    if (docked) return false
    const m = this.metrics
    return (
      Math.abs(x - m.basinW * 0.5) < Math.min(320, m.basinW * 0.36) &&
      Math.abs(y - (m.basinH * 0.5 - (m.compact ? Math.min(62, m.basinH * 0.075) : 6))) <
          Math.min(m.basinH * 0.17, 112)
    )
  }

  private syncSingleToyOutputs(
    index: number,
    b: ToyBody,
    renderX: number,
    renderY: number,
    isDocked: boolean,
  ): void {
    this.syncMotion(b)
    const gToy = this.paneInput.toys[index]
    if (gToy) {
      const bw = Math.max(1, this.metrics.basinW)
      const bh = Math.max(1, this.metrics.basinH)
      gToy.nx = b.x / bw
      gToy.ny = b.y / bh
      gToy.rx = (b.w * 0.56) / bw
      gToy.ry = (b.h * 0.56) / bh
    }

    const pw = Math.round(b.w)
    const ph = Math.round(b.h)
    const borderRadius = computeToyBorderRadius(b.id, pw, ph, b.homeRadius, isDocked)
    const rs = this.renderStateById[b.id]
    rs.sizeChanged = pw !== rs.width || ph !== rs.height || borderRadius !== rs.borderRadius
    rs.renderX = renderX
    rs.renderY = renderY
    rs.width = pw
    rs.height = ph
    rs.borderRadius = borderRadius
    rs.overCenter = this.computeOverCenter(renderX, renderY, isDocked)
    rs.docked = isDocked
  }
}
