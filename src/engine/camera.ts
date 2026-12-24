import type { RoomId } from '@/domain'
import { getCameraTarget } from './layout'
import { advanceSpringAxis } from './physics'
import type { LayoutMetrics } from './types'

const CAMERA_OMEGA = 5.4
const CAMERA_POS_EPS = 0.35
const CAMERA_VEL_EPS = 1.2

export interface CameraState {
  x: number
  y: number
  vx: number
  vy: number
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
    if (!room || Math.hypot(x - this.state.x, y - this.state.y) >= CAMERA_POS_EPS) {
      this.state.settled = false
    }
  }

  resize(room: RoomId | null, metrics: LayoutMetrics, reducedMotion: boolean) {
    this.target = getCameraTarget(room, metrics)
    if (reducedMotion || this.state.settled) this.snap()
  }

  private snap() {
    const [x, y] = this.target
    this.state.x = x
    this.state.y = y
    this.state.vx = this.state.vy = 0
    this.state.settled = true
  }

  step(dt: number, reducedMotion: boolean): boolean {
    const cam = this.state
    if (cam.settled && cam.x === this.target[0] && cam.y === this.target[1]) return false
    if (reducedMotion) {
      this.snap()
      return false
    }

    const [x, y] = this.target
    ;[cam.x, cam.vx] = advanceSpringAxis(cam.x, cam.vx, x, CAMERA_OMEGA, dt)
    ;[cam.y, cam.vy] = advanceSpringAxis(cam.y, cam.vy, y, CAMERA_OMEGA, dt)
    if (
      Math.hypot(x - cam.x, y - cam.y) < CAMERA_POS_EPS &&
      Math.hypot(cam.vx, cam.vy) < CAMERA_VEL_EPS
    ) {
      this.snap()
      return false
    }
    cam.settled = false
    return true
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
