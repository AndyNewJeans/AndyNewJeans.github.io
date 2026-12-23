import { ROOM_IDS, ROOM_REGISTRY, type RoomId } from '@/domain'
import {
  computeMetrics,
  computeToyBorderRadius,
  getBasinBounds,
  getCameraTarget,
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

export const DRAG_THRESHOLD_PX = 6
export const MAX_FLICK_SPEED = 1100
const FLICK_SAMPLE_WINDOW_MS = 75
const POINTER_MOVE_EPS = 0.0005

const CAMERA_OMEGA = 5.4
const CAMERA_POS_EPS = 0.35
const CAMERA_VEL_EPS = 1.2

const DOCK_OMEGA = 6.2
const DOCK_POS_EPS = 0.3
const DOCK_VEL_EPS = 1.0

const RETURN_OMEGA = 8.2
const RETURN_POS_EPS = 1.4
const RETURN_VEL_EPS = 6.0

const SIZE_LERP_RATE = 8.5
const SIZE_SETTLE_EPS = 0.05

const FRICTION_RATE = 2.65
const VELOCITY_STOP_EPS = 1.8
const WALL_RESTITUTION = 0.58
const PAIRWISE_RESTITUTION = 0.64

const WIDE_DRIFT_AMP = 3.0
const COMPACT_DRIFT_AMP = 1.6

export interface BasinViewportRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface CameraState {
  x: number
  y: number
  vx: number
  vy: number
  settled: boolean
}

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

export interface ToyPointerUpResult {
  readonly kind: 'click' | 'flick' | 'cancelled' | 'noop'
  readonly id?: RoomId
  readonly vx?: number
  readonly vy?: number
}

export interface WorldSimulationOptions {
  readonly initialRoom?: RoomId | null
  readonly reducedMotion?: boolean
  readonly onSettle?: (room: RoomId) => void
}

interface DragState {
  readonly id: RoomId
  readonly pointerId: number
  readonly startClientX: number
  readonly startClientY: number
  readonly offsetX: number
  readonly offsetY: number
  moved: boolean
  samples: Array<{ x: number; y: number; t: number }>
}

interface MutableToyMotion {
  readonly id: RoomId
  vx: number
  vy: number
  dragging: boolean
  docked: boolean
}

interface SizeTrack {
  width: number
  height: number
  borderRadius: number
}

function advanceSpringAxis(
  pos: number,
  vel: number,
  target: number,
  omega: number,
  dt: number,
): readonly [number, number] {
  const nextVel = vel + (omega * omega * (target - pos) - 2 * omega * vel) * dt
  return [pos + nextVel * dt, nextVel]
}

export class WorldSimulation {
  private metrics: LayoutMetrics
  private activeRoom: RoomId | null
  private reducedMotion: boolean
  private onSettleCallback: ((room: RoomId) => void) | undefined
  private settleEmittedForRoom: RoomId | null

  private readonly cameraState: CameraState
  private readonly bodies: ToyBody[]
  private readonly bodyById: Record<RoomId, ToyBody>
  private readonly motionById: Record<RoomId, MutableToyMotion>
  private readonly renderStates: ToyRenderState[]
  private readonly renderStateById: Record<RoomId, ToyRenderState>
  private readonly lastSizeById: Record<RoomId, SizeTrack>
  private readonly paneInput: PaneFrameInput
  private readonly pointerState: BasinPointerState = {
    nx: 0.5,
    ny: 0.5,
    inside: false,
  }

  private basinRect: BasinViewportRect
  private drag: DragState | null = null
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

    const [camX, camY] = getCameraTarget(this.activeRoom, this.metrics)
    this.cameraState = { x: camX, y: camY, vx: 0, vy: 0, settled: true }
    this.headlineOpacity = this.computeHeadlineOpacity()

    const isDocked = this.activeRoom !== null
    this.dockSettled = isDocked

    const bodyById = {} as Record<RoomId, ToyBody>
    const motionById = {} as Record<RoomId, MutableToyMotion>
    const renderStateById = {} as Record<RoomId, ToyRenderState>
    const lastSizeById = {} as Record<RoomId, SizeTrack>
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
      lastSizeById[id] = { width: pw, height: ph, borderRadius }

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
    this.lastSizeById = lastSizeById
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
    if (room !== null) {
      this.returning = false
      this.settleEmittedForRoom = null
      this.dockSettled = false
      this.cancelDrag()
      const [tx, ty] = getCameraTarget(room, this.metrics)
      if (Math.hypot(tx - this.cameraState.x, ty - this.cameraState.y) >= CAMERA_POS_EPS) {
        this.cameraState.settled = false
      }
    } else {
      this.returning = true
      this.settleEmittedForRoom = null
      this.dockSettled = false
      this.cancelDrag()
      this.cameraState.settled = false
    }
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

    const [tx, ty] = getCameraTarget(this.activeRoom, m)
    if (this.reducedMotion || this.cameraState.settled) {
      this.cameraState.x = tx
      this.cameraState.y = ty
      this.cameraState.vx = 0
      this.cameraState.vy = 0
      this.cameraState.settled = true
    } else {
      this.cameraState.settled = false
    }

    const isDocked = this.activeRoom !== null
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i]
      if (!b) continue
      const shape = getToyShape(b.id, m)
      const [hx, hy] = getHomePoint(b.id, m)
      // Preserve manual placement as an offset from the new responsive anchor.
      if (!isDocked && !b.dragging) {
        b.x = hx + (b.x - b.homeX) * m.basinW / previous.basinW
        b.y = hy + (b.y - b.homeY) * m.basinH / previous.basinH
      }
      b.homeW = shape.w
      b.homeH = shape.h
      b.homeRadius = shape.radius
      b.homeX = hx
      b.homeY = hy

      if (this.activeRoom !== null) {
        const [dx, dy] = getDockedPoint(b.orderIndex, this.activeRoom, m)
        b.x = dx
        b.y = dy
        b.vx = 0
        b.vy = 0
        b.w = m.dockSize
        b.h = m.dockSize
      } else {
        const bounds = getBasinBounds(m, shape.w, shape.h)
        b.x = Math.max(bounds.left, Math.min(bounds.right, b.x))
        b.y = Math.max(bounds.top, Math.min(bounds.bottom, b.y))
        b.w = shape.w
        b.h = shape.h
      }

      this.syncSingleToyOutputs(i, b, b.x, b.y, isDocked)
    }

    this.headlineOpacity = this.computeHeadlineOpacity()
    this.dockSettled = isDocked && this.cameraState.settled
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
    return this.drag ? this.drag.id : null
  }

  cancelDrag(id?: RoomId, pointerId?: number): boolean {
    const drag = this.drag
    if (!drag) return false
    if (id !== undefined && drag.id !== id) return false
    if (pointerId !== undefined && drag.pointerId !== pointerId) return false

    this.drag = null
    const body = this.bodyById[drag.id]
    body.vx = 0
    body.vy = 0
    const mot = this.motionById[drag.id]
    mot.vx = 0
    mot.vy = 0
    this.setToyDragging(drag.id, false)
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
    if (this.activeRoom !== null || this.drag !== null) {
      return false
    }
    if (basinRect) {
      this.setBasinRect(basinRect)
    }

    const body = this.bodyById[id]
    this.returning = false
    body.vx = 0
    body.vy = 0

    const px = clientX - this.basinRect.left
    const py = clientY - this.basinRect.top

    this.drag = {
      id,
      pointerId,
      startClientX: clientX,
      startClientY: clientY,
      offsetX: body.x - px,
      offsetY: body.y - py,
      moved: false,
      samples: [{ x: body.x, y: body.y, t: timeStamp }],
    }

    const mot = this.motionById[id]
    mot.vx = 0
    mot.vy = 0
    this.setToyDragging(id, true)
    return true
  }

  pointerMoveToy(
    id: RoomId,
    pointerId: number,
    clientX: number,
    clientY: number,
    timeStamp: number,
  ): boolean {
    const drag = this.drag
    if (!drag || drag.id !== id || drag.pointerId !== pointerId) {
      return false
    }

    const body = this.bodyById[id]
    const movedDist = Math.hypot(
      clientX - drag.startClientX,
      clientY - drag.startClientY,
    )
    if (!drag.moved && movedDist >= DRAG_THRESHOLD_PX) {
      drag.moved = true
    }

    const bounds = getBasinBounds(this.metrics, body.homeW, body.homeH)
    const x = clientX - this.basinRect.left + drag.offsetX
    const y = clientY - this.basinRect.top + drag.offsetY
    const nextX = Math.max(bounds.left, Math.min(bounds.right, x))
    const nextY = Math.max(bounds.top, Math.min(bounds.bottom, y))

    const prevSample = drag.samples[drag.samples.length - 1]
    const dtInst = Math.max(0.012, (timeStamp - (prevSample?.t ?? timeStamp)) / 1000)
    body.vx = (nextX - body.x) / dtInst
    body.vy = (nextY - body.y) / dtInst
    body.x = nextX
    body.y = nextY

    drag.samples.push({ x: nextX, y: nextY, t: timeStamp })
    while (drag.samples.length > 2) {
      const oldest = drag.samples[0]
      if (!oldest || timeStamp - oldest.t <= FLICK_SAMPLE_WINDOW_MS) break
      drag.samples.shift()
    }

    const mot = this.motionById[id]
    mot.vx = body.vx
    mot.vy = body.vy
    this.setToyDragging(id, true)
    return true
  }

  pointerUpToy(
    id: RoomId,
    pointerId: number,
    cancelled = false,
    releasedAt?: number,
  ): ToyPointerUpResult {
    const drag = this.drag
    if (!drag || drag.id !== id || drag.pointerId !== pointerId) {
      return { kind: 'noop' }
    }

    if (cancelled) {
      this.cancelDrag(id, pointerId)
      return { kind: 'cancelled', id }
    }

    this.drag = null
    this.setToyDragging(id, false)

    const body = this.bodyById[id]
    if (!drag.moved) {
      body.vx = 0
      body.vy = 0
      this.motionById[id].vx = 0
      this.motionById[id].vy = 0
      return { kind: 'click', id }
    }

    const first = drag.samples[0]
    const last = drag.samples[drag.samples.length - 1]
    if (!first || !last) return { kind: 'click', id }

    // A pause before release cancels the flick.
    if (releasedAt !== undefined && releasedAt - last.t > FLICK_SAMPLE_WINDOW_MS) {
      body.vx = body.vy = 0
      this.motionById[id].vx = this.motionById[id].vy = 0
      return { kind: 'flick', id, vx: 0, vy: 0 }
    }
    const dtSec = Math.max(0.012, (last.t - first.t) / 1000)
    let vx = (last.x - first.x) / dtSec
    let vy = (last.y - first.y) / dtSec
    const mag = Math.hypot(vx, vy)
    if (mag > MAX_FLICK_SPEED) {
      vx = (vx / mag) * MAX_FLICK_SPEED
      vy = (vy / mag) * MAX_FLICK_SPEED
    }

    body.vx = vx
    body.vy = vy
    this.motionById[id].vx = vx
    this.motionById[id].vy = vy
    return { kind: 'flick', id, vx, vy }
  }

  step(dt: number, elapsed: number): boolean {
    const safeDt = Math.min(0.04, Math.max(0.001, dt))

    const room = this.activeRoom
    const camMoving = this.stepCamera(safeDt)
    const targetDrift = this.pointerState.inside ? 0 : 1
    this.driftWeight += (targetDrift - this.driftWeight) * (1 - Math.exp(-14 * safeDt))
    if (Math.abs(targetDrift - this.driftWeight) < 0.001) this.driftWeight = targetDrift
    this.headlineOpacity = this.computeHeadlineOpacity()

    if (room !== null && this.cameraState.settled && this.settleEmittedForRoom !== room) {
      this.settleEmittedForRoom = room
      this.onSettleCallback?.(room)
    }

    const sizeLerp = this.reducedMotion ? 1 : 1 - Math.exp(-SIZE_LERP_RATE * safeDt)
    const anyToyActive =
      room !== null
        ? this.stepDockedToys(room, safeDt, sizeLerp, camMoving)
        : this.stepFreeToys(safeDt, sizeLerp)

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
    return this.cameraState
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

  private setToyDragging(id: RoomId, dragging: boolean): void {
    const body = this.bodyById[id]
    body.dragging = dragging
    this.motionById[id].dragging = dragging
    const gToy = this.paneInput.toys[body.orderIndex]
    if (gToy) {
      gToy.dragging = dragging
    }
  }

  private stepCamera(safeDt: number): boolean {
    const cam = this.cameraState
    const [targetCamX, targetCamY] = getCameraTarget(this.activeRoom, this.metrics)
    if (this.reducedMotion) {
      cam.x = targetCamX
      cam.y = targetCamY
      cam.vx = 0
      cam.vy = 0
      cam.settled = true
      return false
    }

    ;[cam.x, cam.vx] = advanceSpringAxis(cam.x, cam.vx, targetCamX, CAMERA_OMEGA, safeDt)
    ;[cam.y, cam.vy] = advanceSpringAxis(cam.y, cam.vy, targetCamY, CAMERA_OMEGA, safeDt)

    const closeEnough =
      Math.hypot(targetCamX - cam.x, targetCamY - cam.y) < CAMERA_POS_EPS &&
      Math.hypot(cam.vx, cam.vy) < CAMERA_VEL_EPS
    if (closeEnough) {
      cam.x = targetCamX
      cam.y = targetCamY
      cam.vx = 0
      cam.vy = 0
      cam.settled = true
      return false
    }
    cam.settled = false
    return true
  }

  private stepDockedToys(
    room: RoomId,
    safeDt: number,
    sizeLerp: number,
    camMoving: boolean,
  ): boolean {
    const m = this.metrics
    let anyToyActive = false

    for (const b of this.bodies) {
      const [tx, ty] = getDockedPoint(b.orderIndex, room, m)
      if (this.reducedMotion) {
        b.x = tx
        b.y = ty
        b.vx = 0
        b.vy = 0
        b.w = m.dockSize
        b.h = m.dockSize
        continue
      }

      ;[b.x, b.vx] = advanceSpringAxis(b.x, b.vx, tx, DOCK_OMEGA, safeDt)
      ;[b.y, b.vy] = advanceSpringAxis(b.y, b.vy, ty, DOCK_OMEGA, safeDt)

      let posSettled = false
      if (
        Math.hypot(tx - b.x, ty - b.y) < DOCK_POS_EPS &&
        Math.hypot(b.vx, b.vy) < DOCK_VEL_EPS
      ) {
        b.x = tx
        b.y = ty
        b.vx = 0
        b.vy = 0
        posSettled = true
      }

      b.w += (m.dockSize - b.w) * sizeLerp
      b.h += (m.dockSize - b.h) * sizeLerp
      if (Math.abs(m.dockSize - b.w) < SIZE_SETTLE_EPS) b.w = m.dockSize
      if (Math.abs(m.dockSize - b.h) < SIZE_SETTLE_EPS) b.h = m.dockSize

      if (!posSettled || b.w !== m.dockSize || b.h !== m.dockSize) {
        anyToyActive = true
      }
    }

    this.dockSettled = !camMoving && !anyToyActive
    return anyToyActive
  }

  private stepFreeToys(safeDt: number, sizeLerp: number): boolean {
    this.dockSettled = false
    const returning = this.returning
    let allReturned = returning
    let anyToyActive = false

    for (const b of this.bodies) {
      this.lerpBodyToHomeSize(b, sizeLerp)
      if (b.dragging) {
        allReturned = false
        anyToyActive = true
        continue
      }

      const moved = returning
        ? this.stepReturningBody(b, safeDt)
        : this.stepCoastingBody(b, safeDt)
      if (moved) {
        if (returning) allReturned = false
        anyToyActive = true
      }

      this.clampBodyToBounds(b, true)
      if (b.w !== b.homeW || b.h !== b.homeH || b.vx !== 0 || b.vy !== 0) {
        anyToyActive = true
      }
    }

    if (this.resolvePairwiseCollisions()) {
      anyToyActive = true
    }

    for (const b of this.bodies) {
      this.clampBodyToBounds(b, false)
    }

    if (returning && allReturned) {
      this.returning = false
    }
    return anyToyActive
  }

  private lerpBodyToHomeSize(b: ToyBody, sizeLerp: number): void {
    b.w += (b.homeW - b.w) * sizeLerp
    b.h += (b.homeH - b.h) * sizeLerp
    if (Math.abs(b.homeW - b.w) < SIZE_SETTLE_EPS) b.w = b.homeW
    if (Math.abs(b.homeH - b.h) < SIZE_SETTLE_EPS) b.h = b.homeH
  }

  private stepReturningBody(b: ToyBody, safeDt: number): boolean {
    if (this.reducedMotion) {
      b.x = b.homeX
      b.y = b.homeY
      b.vx = 0
      b.vy = 0
      b.w = b.homeW
      b.h = b.homeH
      return false
    }

    ;[b.x, b.vx] = advanceSpringAxis(b.x, b.vx, b.homeX, RETURN_OMEGA, safeDt)
    ;[b.y, b.vy] = advanceSpringAxis(b.y, b.vy, b.homeY, RETURN_OMEGA, safeDt)

    const stillReturning =
      Math.hypot(b.homeX - b.x, b.homeY - b.y) > RETURN_POS_EPS ||
      Math.hypot(b.vx, b.vy) > RETURN_VEL_EPS
    if (!stillReturning) {
      b.x = b.homeX
      b.y = b.homeY
      b.vx = 0
      b.vy = 0
    }
    return stillReturning
  }

  private stepCoastingBody(b: ToyBody, safeDt: number): boolean {
    b.x += b.vx * safeDt
    b.y += b.vy * safeDt
    const friction = Math.exp(-FRICTION_RATE * safeDt)
    b.vx *= friction
    b.vy *= friction
    if (Math.hypot(b.vx, b.vy) < VELOCITY_STOP_EPS) {
      b.vx = 0
      b.vy = 0
      return false
    }
    return true
  }

  private clampBodyToBounds(b: ToyBody, bounce: boolean): void {
    const bounds = getBasinBounds(this.metrics, b.homeW, b.homeH)
    if (b.x < bounds.left) {
      b.x = bounds.left
      if (bounce && b.vx < 0) b.vx = -b.vx * WALL_RESTITUTION
    } else if (b.x > bounds.right) {
      b.x = bounds.right
      if (bounce && b.vx > 0) b.vx = -b.vx * WALL_RESTITUTION
    }
    if (b.y < bounds.top) {
      b.y = bounds.top
      if (bounce && b.vy < 0) b.vy = -b.vy * WALL_RESTITUTION
    } else if (b.y > bounds.bottom) {
      b.y = bounds.bottom
      if (bounce && b.vy > 0) b.vy = -b.vy * WALL_RESTITUTION
    }
  }

  private resolvePairwiseCollisions(): boolean {
    const gapPad = this.metrics.compact ? 12 : 22
    let collided = false

    for (let i = 0; i < this.bodies.length; i++) {
      const a = this.bodies[i]
      if (!a) continue
      for (let j = i + 1; j < this.bodies.length; j++) {
        const b = this.bodies[j]
        if (!b) continue
        if (this.resolveBodyPair(a, b, gapPad)) {
          collided = true
        }
      }
    }
    return collided
  }

  private resolveBodyPair(a: ToyBody, b: ToyBody, gapPad: number): boolean {
    const minDist = (a.homeW + a.homeH + b.homeW + b.homeH) * 0.26 + gapPad
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dist = Math.hypot(dx, dy)
    if (dist >= minDist) return false

    const nx = dist > 0.001 ? dx / dist : 1
    const ny = dist > 0.001 ? dy / dist : 0
    const overlap = minDist - dist

    if (a.dragging || b.dragging) {
      const held = a.dragging ? a : b
      const free = a.dragging ? b : a
      const sign = a.dragging ? 1 : -1
      free.x += sign * nx * overlap
      free.y += sign * ny * overlap
      this.clampBodyToBounds(free, false)
      // If the wall blocks separation, slide around the held creature along the wall.
      const gapX = free.x - held.x
      const gapY = free.y - held.y
      if (Math.hypot(gapX, gapY) < minDist - 0.001) {
        if (Math.abs(gapX) < Math.abs(nx * minDist) - 0.001) {
          const direction = held.y < this.metrics.basinH / 2 ? 1 : -1
          free.y = held.y + direction * Math.sqrt(minDist ** 2 - gapX ** 2)
        } else {
          const direction = held.x < this.metrics.basinW / 2 ? 1 : -1
          free.x = held.x + direction * Math.sqrt(minDist ** 2 - gapY ** 2)
        }
      }
      const shove = Math.max(115, overlap * 16) / minDist
      free.vx += (free.x - held.x) * shove
      free.vy += (free.y - held.y) * shove
      return true
    }

    const push = overlap * 0.5
    a.x -= nx * push
    a.y -= ny * push
    b.x += nx * push
    b.y += ny * push

    const relNorm = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
    if (relNorm < 0) {
      const impulse = (-(1 + PAIRWISE_RESTITUTION) * relNorm) * 0.5
      a.vx -= impulse * nx
      a.vy -= impulse * ny
      b.vx += impulse * nx
      b.vy += impulse * ny
    }
    return true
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

  private computeHeadlineOpacity(): number {
    const m = this.metrics
    const homeDist = Math.hypot(
      this.cameraState.x - m.w * 0.5,
      this.cameraState.y - m.h * 0.5,
    )
    const away = Math.min(1, homeDist / Math.max(220, Math.min(m.w, m.h) * 0.38))
    return Math.max(0, 1 - away * 2.4)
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
    const mot = this.motionById[b.id]
    mot.vx = b.vx
    mot.vy = b.vy
    mot.dragging = b.dragging
    mot.docked = isDocked

    const gToy = this.paneInput.toys[index]
    if (gToy) {
      const bw = Math.max(1, this.metrics.basinW)
      const bh = Math.max(1, this.metrics.basinH)
      gToy.nx = b.x / bw
      gToy.ny = b.y / bh
      gToy.rx = (b.w * 0.56) / bw
      gToy.ry = (b.h * 0.56) / bh
      gToy.dragging = b.dragging
    }

    const pw = Math.round(b.w)
    const ph = Math.round(b.h)
    const borderRadius = computeToyBorderRadius(b.id, pw, ph, b.homeRadius, isDocked)
    const prev = this.lastSizeById[b.id]
    const sizeChanged =
      pw !== prev.width || ph !== prev.height || borderRadius !== prev.borderRadius

    if (sizeChanged) {
      prev.width = pw
      prev.height = ph
      prev.borderRadius = borderRadius
    }

    const rs = this.renderStateById[b.id]
    rs.renderX = renderX
    rs.renderY = renderY
    rs.width = pw
    rs.height = ph
    rs.borderRadius = borderRadius
    rs.overCenter = this.computeOverCenter(renderX, renderY, isDocked)
    rs.docked = isDocked
    rs.sizeChanged = sizeChanged
  }
}
