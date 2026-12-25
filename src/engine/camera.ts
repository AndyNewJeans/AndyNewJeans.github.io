import type { RoomId } from '@/domain'
import { getCameraTarget } from './layout'
import { approachPoint, type MovingPoint } from './spring'
import type { LayoutMetrics } from './types'

const CAMERA = { omega: 5.4, positionTolerance: 0.35, speedTolerance: 1.2 }

export interface CameraState extends MovingPoint {
  settled: boolean
}

export class WorldCamera {
  readonly state: CameraState
  private target: readonly [number, number]

  constructor(room: RoomId | null, metrics: LayoutMetrics) {
    this.target = getCameraTarget(room, metrics)
    const [x, y] = this.target
    this.state = { x, y, vx: 0, vy: 0, settled: true }
  }

  navigate(room: RoomId | null, metrics: LayoutMetrics) {
    this.target = getCameraTarget(room, metrics)
    const [x, y] = this.target
    if (!room || Math.hypot(x - this.state.x, y - this.state.y) >= CAMERA.positionTolerance) {
      this.state.settled = false
    }
  }

  resize(room: RoomId | null, metrics: LayoutMetrics, reducedMotion: boolean) {
    this.target = getCameraTarget(room, metrics)
    if (reducedMotion || this.state.settled) this.step(0, true)
  }

  step(dt: number, reducedMotion: boolean): boolean {
    const [x, y] = this.target
    const cam = this.state
    if (cam.settled && cam.x === x && cam.y === y) return false
    cam.settled = !approachPoint(cam, x, y, dt, CAMERA, reducedMotion)
    return !cam.settled
  }

  headlineOpacity(m: LayoutMetrics): number {
    const homeDist = Math.hypot(
      this.state.x - m.w * 0.5,
      this.state.y - m.h * 0.5,
    )
    const away = Math.min(1, homeDist / Math.max(220, Math.min(m.w, m.h) * 0.38))
    return Math.max(0, 1 - away * 2.4)
  }
}
