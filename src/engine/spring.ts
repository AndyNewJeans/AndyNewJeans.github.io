interface Spring {
  readonly omega: number
  readonly positionTolerance: number
  readonly speedTolerance: number
}

export interface MovingPoint {
  x: number
  y: number
  vx: number
  vy: number
}

// A critically damped spring in CSS pixels. Return true while another step is needed.
export function approachPoint(
  point: MovingPoint,
  x: number,
  y: number,
  dt: number,
  spring: Spring,
  reducedMotion: boolean,
) {
  if (!reducedMotion) {
    const { omega, positionTolerance, speedTolerance } = spring
    point.vx += (omega * omega * (x - point.x) - 2 * omega * point.vx) * dt
    point.vy += (omega * omega * (y - point.y) - 2 * omega * point.vy) * dt
    point.x += point.vx * dt
    point.y += point.vy * dt
    if (Math.hypot(x - point.x, y - point.y) >= positionTolerance ||
        Math.hypot(point.vx, point.vy) >= speedTolerance) return true
  }
  point.x = x
  point.y = y
  point.vx = point.vy = 0
  return false
}
