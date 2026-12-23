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
  GardenFrameInput,
  GardenToyEmitter,
  LayoutMetrics,
  ToyBody,
  ToyMotionSnapshot,
  WorldPhase,
} from './types'

export const DRAG_THRESHOLD_PX = 6
export const MAX_FLICK_SPEED = 1100
export const FLICK_SAMPLE_WINDOW_MS = 75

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

const WAKE_SPEED_THRESHOLD = 180
const WAKE_REACH_MULT = 1.25
const WAKE_FORCE = 125
const WAKE_DECAY_RATE = 9.0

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
  private readonly gardenInput: GardenFrameInput

  private basinRect: BasinViewportRect
  private drag: DragState | null = null
  private returning = false
  private dockSettled = false
  private headlineOpacity: number
  private pointerMovedSinceStep = false
  private pointerWave = { x: 0, y: 0, vx: 0, vy: 0, inside: false }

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
    const gardenToys: GardenToyEmitter[] = []

    this.bodies = ROOM_IDS.map((id, orderIndex) => {
      const toySpec = ROOM_REGISTRY[id].toy
      const shape = getToyShape(id, this.metrics.compact)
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

      motionById[id] = {
        id,
        vx: 0,
        vy: 0,
        dragging: false,
        docked: isDocked,
      }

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

      gardenToys.push({
        id,
        nx: ix / Math.max(1, this.metrics.basinW),
        ny: iy / Math.max(1, this.metrics.basinH),
        rx: (w0 * 0.56) / Math.max(1, this.metrics.basinW),
        ry: (h0 * 0.56) / Math.max(1, this.metrics.basinH),
        dragging: false,
        ...(toySpec.clarityAura ? { clarityAura: toySpec.clarityAura } : {}),
      })

      return body
    })

    this.bodyById = bodyById
    this.motionById = motionById
    this.renderStateById = renderStateById
    this.renderStates = ROOM_IDS.map((id) => renderStateById[id])
    this.lastSizeById = lastSizeById
    this.gardenInput = {
      pointerNx: 0.5,
      pointerNy: 0.5,
      prevPointerNx: 0.5,
      prevPointerNy: 0.5,
      pointerInside: false,
      pointerSeq: 0,
      toys: gardenToys,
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
  }

  setActiveRoom(room: RoomId | null): void {
    if (this.activeRoom === room) return
    this.activeRoom = room
    if (room !== null) {
      this.returning = false
      this.settleEmittedForRoom = null
      this.dockSettled = false
      if (this.drag) {
        this.bodyById[this.drag.id].dragging = false
        this.drag = null
      }
      const [tx, ty] = getCameraTarget(room, this.metrics)
      if (Math.hypot(tx - this.cameraState.x, ty - this.cameraState.y) >= CAMERA_POS_EPS) {
        this.cameraState.settled = false
      }
    } else {
      this.returning = true
      this.settleEmittedForRoom = null
      this.dockSettled = false
      this.cameraState.settled = false
    }
  }

  triggerReturnHome(): void {
    if (this.activeRoom === null) {
      this.returning = true
    }
  }

  resize(w: number, h: number): LayoutMetrics {
    const m = computeMetrics(w, h)
    this.metrics = m
    this.basinRect = {
      left: this.basinRect.left,
      top: this.basinRect.top,
      width: m.basinW,
      height: m.basinH,
    }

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
      const shape = getToyShape(b.id, m.compact)
      const [hx, hy] = getHomePoint(b.id, m)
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

  pointerMoveBasin(clientX: number, clientY: number): void {
    const rect = this.basinRect
    const x = clientX - rect.left
    const y = clientY - rect.top

    const prev = this.pointerWave
    this.pointerWave = {
      x,
      y,
      vx: prev.inside ? (x - prev.x) * 40 : 0,
      vy: prev.inside ? (y - prev.y) * 40 : 0,
      inside: true,
    }

    const nx = Math.max(0, Math.min(1, x / Math.max(1, rect.width)))
    const ny = Math.max(0, Math.min(1, y / Math.max(1, rect.height)))
    const g = this.gardenInput
    if (!g.pointerInside) {
      g.prevPointerNx = nx
      g.prevPointerNy = ny
      this.pointerMovedSinceStep = false
    } else if (!this.pointerMovedSinceStep) {
      g.prevPointerNx = g.pointerNx
      g.prevPointerNy = g.pointerNy
      this.pointerMovedSinceStep = true
    }
    g.pointerNx = nx
    g.pointerNy = ny
    g.pointerInside = true
    g.pointerSeq += 1
  }

  pointerLeaveBasin(): void {
    this.pointerWave.inside = false
    this.gardenInput.pointerInside = false
    this.pointerMovedSinceStep = false
  }

  pointerDownToy(
    id: RoomId,
    pointerId: number,
    clientX: number,
    clientY: number,
    timeStamp: number,
    basinRect?: BasinViewportRect,
  ): boolean {
    if (basinRect) {
      this.setBasinRect(basinRect)
    }
    if (this.activeRoom !== null) {
      return false
    }

    const body = this.bodyById[id]
    this.returning = false
    body.dragging = true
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
    mot.dragging = true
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
    const nextX = Math.max(
      bounds.left,
      Math.min(bounds.right, clientX - this.basinRect.left + drag.offsetX),
    )
    const nextY = Math.max(
      bounds.top,
      Math.min(bounds.bottom, clientY - this.basinRect.top + drag.offsetY),
    )

    const prevSample = drag.samples[drag.samples.length - 1]
    const dtInst = Math.max(0.012, (timeStamp - prevSample.t) / 1000)
    body.vx = (nextX - body.x) / dtInst
    body.vy = (nextY - body.y) / dtInst
    body.x = nextX
    body.y = nextY

    drag.samples.push({ x: nextX, y: nextY, t: timeStamp })
    while (
      drag.samples.length > 2 &&
      timeStamp - drag.samples[0].t > FLICK_SAMPLE_WINDOW_MS
    ) {
      drag.samples.shift()
    }

    const mot = this.motionById[id]
    mot.vx = body.vx
    mot.vy = body.vy
    mot.dragging = true
    return true
  }

  pointerUpToy(
    id: RoomId,
    pointerId: number,
    cancelled = false,
  ): ToyPointerUpResult {
    const drag = this.drag
    if (!drag || drag.id !== id || drag.pointerId !== pointerId) {
      return { kind: 'noop' }
    }

    this.drag = null
    const body = this.bodyById[id]
    body.dragging = false
    this.motionById[id].dragging = false

    if (cancelled) {
      return { kind: 'cancelled', id }
    }

    if (!drag.moved) {
      return { kind: 'click', id }
    }

    const first = drag.samples[0]
    const last = drag.samples[drag.samples.length - 1]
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
    this.pointerMovedSinceStep = false

    const m = this.metrics
    const room = this.activeRoom
    const isDocked = room !== null
    const reduced = this.reducedMotion
    const cam = this.cameraState

    // 1. Critically-damped spring camera flight
    const [targetCamX, targetCamY] = getCameraTarget(room, m)
    let camMoving = false
    if (reduced) {
      cam.x = targetCamX
      cam.y = targetCamY
      cam.vx = 0
      cam.vy = 0
      cam.settled = true
    } else {
      const dx = targetCamX - cam.x
      const dy = targetCamY - cam.y
      cam.vx += (CAMERA_OMEGA * CAMERA_OMEGA * dx - 2 * CAMERA_OMEGA * cam.vx) * safeDt
      cam.vy += (CAMERA_OMEGA * CAMERA_OMEGA * dy - 2 * CAMERA_OMEGA * cam.vy) * safeDt
      cam.x += cam.vx * safeDt
      cam.y += cam.vy * safeDt
      if (
        Math.hypot(targetCamX - cam.x, targetCamY - cam.y) < CAMERA_POS_EPS &&
        Math.hypot(cam.vx, cam.vy) < CAMERA_VEL_EPS
      ) {
        cam.x = targetCamX
        cam.y = targetCamY
        cam.vx = 0
        cam.vy = 0
        cam.settled = true
      } else {
        cam.settled = false
        camMoving = true
      }
    }

    this.headlineOpacity = this.computeHeadlineOpacity()

    // Emit deterministic onSettle(room) once camera settles on the target room
    if (room !== null && cam.settled && this.settleEmittedForRoom !== room) {
      this.settleEmittedForRoom = room
      this.onSettleCallback?.(room)
    }

    // 2. Step all 5 living glass toy bodies
    const sizeLerp = reduced ? 1 : 1 - Math.exp(-SIZE_LERP_RATE * safeDt)
    let anyToyActive = false

    if (isDocked && room !== null) {
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i]
        const [tx, ty] = getDockedPoint(b.orderIndex, room, m)
        if (reduced) {
          b.x = tx
          b.y = ty
          b.vx = 0
          b.vy = 0
          b.w = m.dockSize
          b.h = m.dockSize
        } else {
          const dx = tx - b.x
          const dy = ty - b.y
          b.vx += (DOCK_OMEGA * DOCK_OMEGA * dx - 2 * DOCK_OMEGA * b.vx) * safeDt
          b.vy += (DOCK_OMEGA * DOCK_OMEGA * dy - 2 * DOCK_OMEGA * b.vy) * safeDt
          b.x += b.vx * safeDt
          b.y += b.vy * safeDt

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

          const sizeSettled = b.w === m.dockSize && b.h === m.dockSize
          if (!posSettled || !sizeSettled) {
            anyToyActive = true
          }
        }
      }
      this.dockSettled = !camMoving && !anyToyActive
    } else {
      this.dockSettled = false
      const returning = this.returning
      let allReturned = returning
      const wave = this.pointerWave
      const waveSpeed = Math.hypot(wave.vx, wave.vy)

      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i]
        b.w += (b.homeW - b.w) * sizeLerp
        b.h += (b.homeH - b.h) * sizeLerp
        if (Math.abs(b.homeW - b.w) < SIZE_SETTLE_EPS) b.w = b.homeW
        if (Math.abs(b.homeH - b.h) < SIZE_SETTLE_EPS) b.h = b.homeH

        const bounds = getBasinBounds(m, b.homeW, b.homeH)

        if (b.dragging) {
          allReturned = false
          anyToyActive = true
          continue
        }

        if (returning) {
          const dx = b.homeX - b.x
          const dy = b.homeY - b.y
          if (reduced) {
            b.x = b.homeX
            b.y = b.homeY
            b.vx = 0
            b.vy = 0
            b.w = b.homeW
            b.h = b.homeH
          } else {
            b.vx +=
              (RETURN_OMEGA * RETURN_OMEGA * dx - 2 * RETURN_OMEGA * b.vx) * safeDt
            b.vy +=
              (RETURN_OMEGA * RETURN_OMEGA * dy - 2 * RETURN_OMEGA * b.vy) * safeDt
            b.x += b.vx * safeDt
            b.y += b.vy * safeDt
            if (
              Math.hypot(b.homeX - b.x, b.homeY - b.y) > RETURN_POS_EPS ||
              Math.hypot(b.vx, b.vy) > RETURN_VEL_EPS
            ) {
              allReturned = false
              anyToyActive = true
            } else {
              b.x = b.homeX
              b.y = b.homeY
              b.vx = 0
              b.vy = 0
            }
          }
        } else {
          if (!reduced && wave.inside && waveSpeed > WAKE_SPEED_THRESHOLD) {
            const dpx = b.x - wave.x
            const dpy = b.y - wave.y
            const dist = Math.hypot(dpx, dpy)
            const reach = Math.max(b.homeW, b.homeH) * WAKE_REACH_MULT
            if (dist > Math.min(b.homeW, b.homeH) * 0.42 && dist < reach) {
              const falloff = (1 - dist / reach) * Math.min(1, waveSpeed / 950)
              b.vx += (dpx / dist) * falloff * WAKE_FORCE * safeDt
              b.vy += (dpy / dist) * falloff * WAKE_FORCE * safeDt
            }
          }

          b.x += b.vx * safeDt
          b.y += b.vy * safeDt
          const friction = Math.exp(-FRICTION_RATE * safeDt)
          b.vx *= friction
          b.vy *= friction
          if (Math.hypot(b.vx, b.vy) < VELOCITY_STOP_EPS) {
            b.vx = 0
            b.vy = 0
          } else {
            anyToyActive = true
          }
        }

        if (b.x < bounds.left) {
          b.x = bounds.left
          if (b.vx < 0) b.vx = -b.vx * WALL_RESTITUTION
        } else if (b.x > bounds.right) {
          b.x = bounds.right
          if (b.vx > 0) b.vx = -b.vx * WALL_RESTITUTION
        }
        if (b.y < bounds.top) {
          b.y = bounds.top
          if (b.vy < 0) b.vy = -b.vy * WALL_RESTITUTION
        } else if (b.y > bounds.bottom) {
          b.y = bounds.bottom
          if (b.vy > 0) b.vy = -b.vy * WALL_RESTITUTION
        }

        if (b.w !== b.homeW || b.h !== b.homeH || b.vx !== 0 || b.vy !== 0) {
          anyToyActive = true
        }
      }

      // Elastic pairwise collisions using each toy's own footprint radius
      const gapPad = m.compact ? 12 : 22
      for (let i = 0; i < this.bodies.length; i++) {
        for (let j = i + 1; j < this.bodies.length; j++) {
          const a = this.bodies[i]
          const b = this.bodies[j]
          const ra = (a.homeW + a.homeH) * 0.26
          const rb = (b.homeW + b.homeH) * 0.26
          const minDist = ra + rb + gapPad
          const dx = b.x - a.x
          const dy = b.y - a.y
          const dist = Math.hypot(dx, dy)
          if (dist > 0.001 && dist < minDist) {
            const nx = dx / dist
            const ny = dy / dist
            const overlap = minDist - dist

            if (a.dragging && !b.dragging) {
              b.x += nx * overlap
              b.y += ny * overlap
              b.vx += nx * Math.max(115, overlap * 16)
              b.vy += ny * Math.max(115, overlap * 16)
              anyToyActive = true
            } else if (b.dragging && !a.dragging) {
              a.x -= nx * overlap
              a.y -= ny * overlap
              a.vx -= nx * Math.max(115, overlap * 16)
              a.vy -= ny * Math.max(115, overlap * 16)
              anyToyActive = true
            } else if (!a.dragging && !b.dragging) {
              const push = overlap * 0.5
              a.x -= nx * push
              a.y -= ny * push
              b.x += nx * push
              b.y += ny * push

              const rvx = b.vx - a.vx
              const rvy = b.vy - a.vy
              const relNorm = rvx * nx + rvy * ny
              if (relNorm < 0) {
                const impulse = (-(1 + PAIRWISE_RESTITUTION) * relNorm) * 0.5
                a.vx -= impulse * nx
                a.vy -= impulse * ny
                b.vx += impulse * nx
                b.vy += impulse * ny
              }
              anyToyActive = true
            }
          }
        }
      }

      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i]
        const bounds = getBasinBounds(m, b.homeW, b.homeH)
        b.x = Math.max(bounds.left, Math.min(bounds.right, b.x))
        b.y = Math.max(bounds.top, Math.min(bounds.bottom, b.y))
      }

      const waveDecay = Math.exp(-WAKE_DECAY_RATE * safeDt)
      wave.vx *= waveDecay
      wave.vy *= waveDecay
      if (Math.hypot(wave.vx, wave.vy) < 0.1) {
        wave.vx = 0
        wave.vy = 0
      }

      if (returning && allReturned) {
        this.returning = false
      }
    }

    // 3. Push outputs to motion map, GardenFrameInput, and per-toy DOM render states
    const baseDrift = m.compact ? COMPACT_DRIFT_AMP : WIDE_DRIFT_AMP
    let anyDrift = false

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i]
      const speedMag = Math.hypot(b.vx, b.vy)
      const driftAmp =
        reduced || isDocked || b.dragging || this.returning
          ? 0
          : Math.max(0, 1 - speedMag / 160) * baseDrift
      if (driftAmp > 0.001) {
        anyDrift = true
      }
      const driftX = driftAmp > 0 ? Math.sin(elapsed * b.speed + b.phase) * driftAmp : 0
      const driftY =
        driftAmp > 0 ? Math.cos(elapsed * (b.speed * 0.84) + b.phase * 1.25) * driftAmp : 0

      this.syncSingleToyOutputs(i, b, b.x + driftX, b.y + driftY, isDocked)
    }

    return camMoving || anyToyActive || anyDrift
  }

  getMetrics(): LayoutMetrics {
    return this.metrics
  }

  getActiveRoom(): RoomId | null {
    return this.activeRoom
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

  getDraggingId(): RoomId | null {
    return this.drag?.id ?? null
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

  getGardenInput(): GardenFrameInput {
    return this.gardenInput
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
      Math.abs(y - (m.basinH * 0.5 - 12)) < (m.compact ? 88 : 112)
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

    const gToy = this.gardenInput.toys[index]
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
