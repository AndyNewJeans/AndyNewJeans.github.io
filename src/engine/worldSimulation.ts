import { ROOM_IDS, type RoomId } from '@/domain'
import { WorldCamera, type CameraState } from './camera'
import { CharmGestures } from './gestures'
import { CUP_RADIUS, computeMetrics } from './layout'
import { createCharm, resizeCharms, stepCharms } from './physics'
import type { CharmBody, LayoutMetrics, PaneFrameInput, CharmPlacement } from './types'

interface WorldSimulationOptions {
  readonly initialRoom?: RoomId | null
  readonly reducedMotion?: boolean
}

const HOME: CharmPlacement = { phase: 'home', room: null }
const RETURNING: CharmPlacement = { phase: 'returning', room: null }

export class WorldSimulation {
  private metrics: LayoutMetrics
  private placement: CharmPlacement
  private reducedMotion: boolean
  private pendingSettle = false
  private onSettle: ((room: RoomId) => void) | undefined

  private readonly camera: WorldCamera
  private readonly gestures = new CharmGestures()
  private readonly bodies: CharmBody[]
  private readonly pane: PaneFrameInput

  constructor(w: number, h: number, options: WorldSimulationOptions = {}) {
    this.metrics = computeMetrics(w, h)
    const room = options.initialRoom ?? null
    this.placement = room ? { phase: 'docked', room } : HOME
    this.reducedMotion = options.reducedMotion ?? false
    this.camera = new WorldCamera(room, this.metrics)
    this.bodies = ROOM_IDS.map((id, index) => createCharm(id, index, this.metrics, room))
    this.pane = {
      basinWidth: this.metrics.basinW,
      basinHeight: this.metrics.basinH,
      cups: ROOM_IDS.map(id => ({ id, x: 0, y: 0, radius: 0, dragging: false })),
    }
    this.syncContacts()
  }

  getMetrics() { return this.metrics }
  getCamera(): Readonly<CameraState> { return this.camera.state }
  getHeadlineOpacity() { return this.camera.headlineOpacity(this.metrics) }
  getPaneInput() { return this.pane }
  getBodies(): readonly Readonly<CharmBody>[] { return this.bodies }
  getBody(id: RoomId): Readonly<CharmBody> { return this.bodies[ROOM_IDS.indexOf(id)]! }
  getDraggingId() { return this.gestures.owner }

  getPhase() { return this.placement.phase }

  setOnSettle(callback: ((room: RoomId) => void) | undefined) {
    this.onSettle = callback
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced
  }

  setActiveRoom(room: RoomId | null) {
    if (this.placement.room === room) return
    this.cancelDrag()
    this.placement = room ? { phase: 'docked', room } : RETURNING
    this.pendingSettle = room !== null
    this.camera.navigate(room, this.metrics)
    this.syncContacts()
  }

  triggerReturnHome() {
    if (!this.placement.room) this.placement = RETURNING
  }

  resize(w: number, h: number): LayoutMetrics {
    const previous = this.metrics
    const metrics = computeMetrics(w, h)
    this.metrics = metrics
    this.pane.basinWidth = metrics.basinW
    this.pane.basinHeight = metrics.basinH
    this.camera.resize(this.placement.room, metrics, this.reducedMotion)
    resizeCharms(this.bodies, previous, metrics, this.placement)
    this.syncContacts()
    return metrics
  }

  pointerDown(id: RoomId, pointerId: number, x: number, y: number) {
    if (this.placement.room) return false
    const body = this.bodies[ROOM_IDS.indexOf(id)]!
    if (!this.gestures.start(body, pointerId, x, y)) return false
    this.placement = HOME
    this.syncContacts()
    return true
  }

  pointerMove(id: RoomId, pointerId: number, x: number, y: number) {
    return this.gestures.move(id, pointerId, x, y)
  }

  pointerUp(id: RoomId, pointerId: number) {
    const result = this.gestures.release(id, pointerId)
    if (result.kind !== 'noop') this.syncContacts()
    return result
  }

  cancelDrag(id = this.gestures.owner, pointerId?: number) {
    if (!id || this.gestures.release(id, pointerId, true).kind !== 'cancelled') return false
    this.syncContacts()
    return true
  }

  step(dt: number): boolean {
    const delta = Math.min(0.04, Math.max(0.001, dt))
    const cameraMoving = this.camera.step(delta, this.reducedMotion)
    if (this.pendingSettle && this.placement.room && this.camera.state.settled) {
      this.pendingSettle = false
      this.onSettle?.(this.placement.room)
    }

    this.gestures.advance(delta, this.bodies, this.metrics, this.reducedMotion)
    const { travelling, animating } = stepCharms(
      this.bodies, this.placement, this.metrics, delta, this.reducedMotion,
    )
    if (this.placement.phase === 'returning' && !travelling) this.placement = HOME
    this.syncContacts()
    return cameraMoving || travelling || animating
  }

  // Keep a stable view for the water and wire shaders. The contact
  // patch shrinks toward the trailing edge until the seal lifts clear.
  private syncContacts() {
    const { cups } = this.pane
    for (const body of this.bodies) {
      const cup = cups[body.orderIndex]!
      const size = Math.round(body.size)
      const rest = size * CUP_RADIUS
      const radius = this.placement.room ? 0 : rest * Math.max(0, 1 - body.lift * 1.65)
      const shift = Math.max(0, rest - radius)
      cup.x = body.x - body.peelX * shift
      cup.y = body.y - size / 2 + rest - body.peelY * shift
      cup.radius = radius
      cup.dragging = body.dragging
    }
  }
}
