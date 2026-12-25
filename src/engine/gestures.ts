import type { RoomId } from '@/domain'
import { canPlace } from './physics'
import { setCupVelocity } from './suspension'
import type { LayoutMetrics, CharmBody } from './types'

export const DRAG_THRESHOLD_PX = 6

type Release = { kind: 'noop' } | { kind: 'click' | 'placed' | 'cancelled'; id: RoomId }

interface DragState {
  readonly body: CharmBody
  readonly pointerId: number
  readonly startX: number
  readonly startY: number
  readonly offsetX: number
  readonly offsetY: number
  targetX: number
  targetY: number
  moved: boolean
}

// The first tug fixes the peel direction until release. Lifting the seal
// gradually reduces the resistance between the cup and the glass.
function pullCup(b: CharmBody, dx: number, dy: number, distance: number, dt: number) {
  const grip = b.pickedUp ? 2.5 : Math.max(7, b.size * 0.055)
  if (distance < grip) return 0
  if (!b.pickedUp) {
    b.peelX = dx / distance
    b.peelY = dy / distance
    b.pickedUp = true
  }
  const travel = Math.min((distance - 2) * (1 - Math.exp(-14 * dt)), dt * 1250)
  return travel * (0.22 + 0.78 * Math.min(1, Math.max(0, b.lift) / 0.5))
}

export class CharmGestures {
  private drag: DragState | null = null

  get owner(): RoomId | null {
    return this.drag?.body.id ?? null
  }

  start(body: CharmBody, pointerId: number, x: number, y: number) {
    if (this.drag) return false
    body.dragging = true
    body.vx = body.vy = 0
    // Drag deltas use the same CSS pixels as the basin, independent of page offset.
    this.drag = {
      body,
      pointerId,
      startX: x,
      startY: y,
      offsetX: body.x - x,
      offsetY: body.y - y,
      targetX: body.x,
      targetY: body.y,
      moved: false,
    }
    return true
  }

  move(id: RoomId, pointerId: number, x: number, y: number): boolean {
    const drag = this.drag
    if (!drag || drag.body.id !== id || drag.pointerId !== pointerId) return false
    if (!drag.moved && Math.hypot(x - drag.startX, y - drag.startY) < DRAG_THRESHOLD_PX) return false
    drag.moved = true
    drag.targetX = x + drag.offsetX
    drag.targetY = y + drag.offsetY
    return true
  }

  advance(dt: number, bodies: readonly CharmBody[], metrics: LayoutMetrics, reduced: boolean) {
    const drag = this.drag
    if (!drag?.moved) return
    const b = drag.body
    const { bounds } = b.home
    const dx = Math.max(bounds.left, Math.min(bounds.right, drag.targetX)) - b.x
    const dy = Math.max(bounds.top, Math.min(bounds.bottom, drag.targetY)) - b.y
    const distance = Math.hypot(dx, dy)
    const travel = reduced ? distance : pullCup(b, dx, dy, distance, dt)
    if (!travel) {
      setCupVelocity(b, 0, 0)
      return
    }

    // Substeps prevent a fast pointer from jumping through another charm.
    const steps = Math.max(1, Math.ceil(travel / 15))
    const scale = travel / (Math.max(distance, 0.001) * steps)
    const x = b.x
    const y = b.y
    for (let i = 0; i < steps; i++) {
      const nextX = b.x + dx * scale
      const nextY = b.y + dy * scale
      if (canPlace(b, bodies, metrics, nextX, b.y)) b.x = nextX
      if (canPlace(b, bodies, metrics, b.x, nextY)) b.y = nextY
    }
    if (!reduced) setCupVelocity(b, (b.x - x) / dt, (b.y - y) / dt)
  }

  release(id: RoomId, pointerId?: number, cancelled = false): Release {
    const drag = this.drag
    if (!drag || drag.body.id !== id || (pointerId !== undefined && drag.pointerId !== pointerId)) {
      return { kind: 'noop' }
    }
    this.drag = null
    drag.body.dragging = false
    drag.body.pickedUp = false
    // Stopping the cup transfers the remaining momentum to the hanging link.
    setCupVelocity(drag.body, 0, 0)
    if (cancelled) return { kind: 'cancelled', id }
    return { kind: drag.moved ? 'placed' : 'click', id }
  }
}
