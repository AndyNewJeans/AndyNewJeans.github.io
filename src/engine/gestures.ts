import type { RoomId } from '@/domain'
import { getBasinBounds } from './layout'
import type { LayoutMetrics, ToyBody } from './types'

export const DRAG_THRESHOLD_PX = 6
export const MAX_FLICK_SPEED = 1100
const FLICK_SAMPLE_WINDOW_MS = 75

export interface BasinViewportRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface ToyPointerUpResult {
  readonly kind: 'click' | 'flick' | 'cancelled' | 'noop'
  readonly id?: RoomId
  readonly vx?: number
  readonly vy?: number
}

interface DragState {
  readonly body: ToyBody
  readonly pointerId: number
  readonly startClientX: number
  readonly startClientY: number
  readonly offsetX: number
  readonly offsetY: number
  moved: boolean
  samples: Array<{ x: number; y: number; t: number }>
}

export class ToyGestures {
  private drag: DragState | null = null

  get owner(): RoomId | null {
    return this.drag?.body.id ?? null
  }

  start(
    body: ToyBody,
    pointerId: number,
    clientX: number,
    clientY: number,
    timeStamp: number,
    rect: BasinViewportRect,
  ) {
    if (this.drag) return false
    body.dragging = true
    body.vx = body.vy = 0
    this.drag = {
      body,
      pointerId,
      startClientX: clientX,
      startClientY: clientY,
      offsetX: body.x - (clientX - rect.left),
      offsetY: body.y - (clientY - rect.top),
      moved: false,
      samples: [{ x: body.x, y: body.y, t: timeStamp }],
    }
    return true
  }

  move(
    id: RoomId,
    pointerId: number,
    clientX: number,
    clientY: number,
    timeStamp: number,
    rect: BasinViewportRect,
    metrics: LayoutMetrics,
  ): boolean {
    const drag = this.drag
    if (!drag || drag.body.id !== id || drag.pointerId !== pointerId) {
      return false
    }

    const body = drag.body
    const movedDist = Math.hypot(
      clientX - drag.startClientX,
      clientY - drag.startClientY,
    )
    if (!drag.moved && movedDist >= DRAG_THRESHOLD_PX) {
      drag.moved = true
    }

    const bounds = getBasinBounds(metrics, body.homeW, body.homeH)
    const x = clientX - rect.left + drag.offsetX
    const y = clientY - rect.top + drag.offsetY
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

    return true
  }

  release(
    id: RoomId,
    pointerId?: number,
    cancelled = false,
    releasedAt?: number,
  ): ToyPointerUpResult {
    const drag = this.drag
    if (
      !drag ||
      drag.body.id !== id ||
      (pointerId !== undefined && drag.pointerId !== pointerId)
    ) {
      return { kind: 'noop' }
    }
    this.drag = null
    const { body, samples } = drag
    body.dragging = false
    body.vx = body.vy = 0
    if (cancelled) return { kind: 'cancelled', id }
    const first = samples[0]
    const last = samples.at(-1)
    if (!drag.moved || !first || !last) return { kind: 'click', id }

    // A pause before release cancels the flick.
    if (releasedAt !== undefined && releasedAt - last.t > FLICK_SAMPLE_WINDOW_MS) {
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
    return { kind: 'flick', id, vx, vy }
  }
}
