import type { RoomId } from '@/domain'
import type { Joint, Point } from './mesh'

export interface Pose {
  id: RoomId
  time: number
  night: boolean
  active: number
  look: number
  roll: number
  pitch: number
  swing: number
}

// The frog naps in both themes. The other creatures only sleep after sunset.
export function eyeOpening(id: RoomId, night: boolean, engaged: boolean) {
  return engaged || (id !== 'stack' && !night) ? 1 : 0
}

type Transform = [pivot: Point, angles: Point, offset?: Point]
const origin: Point = [0, 0, 0]
const { sin, cos } = Math

export function articulation(joint: Joint, pose: Pose): Transform | null {
  const { id, time: t, active: a, look, roll, swing } = pose
  const wake = a * (1 + sin(t * 4) * 0.15)
  const asleep = pose.night && a < 0.12
  switch (joint) {
    case 'head':
      return [
        [14, -10, 8],
        [0, look * 0.16, look * 0.28],
      ]
    case 'tail':
      return [
        [-15, 15, 5],
        [0, 0, 0.05 * sin(t * 2) + 0.13 * wake + roll * 0.12],
      ]
    case 'left':
    case 'right': {
      const side = joint === 'left' ? -1 : 1
      if (id === 'telemetry')
        return [
          [-16, -13, 6],
          [0, -side * a * 0.36, -side * a * 0.34],
        ]
      const flap = asleep ? 0.74 : a * (0.48 + 0.46 * sin(t * 27))
      if (id === 'agents')
        return [
          [-3, -7, 15],
          [side < 0 ? -flap : 0, side > 0 ? flap : 0, side * 0.13 * wake],
        ]
      return [
        [0, -7, 2],
        [0, -side * flap * 0.76, side * (0.04 * sin(t * 2.4) + a * 0.07 * sin(t * 22))],
      ]
    }
    case 'pollen':
      return a < 0.08
        ? null
        : [
            [22, 16, 0],
            [0, 0, t * 2],
            [6 + 5 * sin(t * 3), 4 * cos(t * 3), 0],
          ]
    case 'mail':
      return [
        [-4, 10, 9],
        [0, 0, swing + 0.045 * sin(t * 2) + a * 0.16 * sin(t * 6)],
      ]
    case 'middle':
      return [
        [0, 22, 0],
        [0, 0, -0.044 * wake - swing * 0.09],
      ]
    case 'top':
      return [
        [0, 10, 0],
        [0, 0, 0.065 * wake + swing * 0.18],
      ]
    case 'frog':
      return [
        [0, 1, 10],
        [0, 0, -0.06 * wake + swing * 0.23],
        [0, -1.7 * wake + 0.42 * (cos(t * 2) - 1), 0],
      ]
    default:
      return [origin, origin]
  }
}
