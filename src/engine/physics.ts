import type { RoomId } from '@/domain'
import { coversHeadline, getCharmHome, getDockedPoint } from './layout'
import { approachPoint } from './spring'
import { stepSuspension, resetSuspension } from './suspension'
import type { LayoutMetrics, CharmBody, CharmPlacement } from './types'

const DOCK = { omega: 6.2, positionTolerance: 0.3, speedTolerance: 1 }
const RETURN = { omega: 8.2, positionTolerance: 1.4, speedTolerance: 6 }

const SIZE_LERP_RATE = 8.5
const SIZE_SETTLE_EPS = 0.05

// Reserve the same space for the printed face and its caption on drag and resize.
export function canPlace(
  body: CharmBody,
  others: readonly CharmBody[],
  m: LayoutMetrics,
  x: number,
  y: number,
): boolean {
  return others.every(other => {
    if (body === other) return true
    const gapX = Math.max(76, (body.size + other.size) * 0.37)
    const captionHidden = y < other.y ? coversHeadline(x, y, m) : coversHeadline(other.x, other.y, m)
    const gapY = (body.size + other.size) * 0.48 + (captionHidden ? 0 : 19)
    const dx = (x - other.x) / gapX
    const dy = (y - other.y) / gapY
    return dx ** 4 + dy ** 4 >= 1
  })
}

export function createCharm(id: RoomId, orderIndex: number, m: LayoutMetrics, room: RoomId | null): CharmBody {
  const home = getCharmHome(id, m)
  const [x, y] = room ? getDockedPoint(orderIndex, room, m) : [home.x, home.y]
  return {
    id, orderIndex, home, x, y, size: room ? m.dockSize : home.size,
    vx: 0, vy: 0, dragging: false,
    pickedUp: false, lift: 0, liftSpeed: 0, peelX: 0, peelY: 0,
    ring: 0, ringSpeed: 0, face: 0, faceSpeed: 0,
  }
}

function constrainToPane(b: CharmBody) {
  const { left, right, top, bottom } = b.home.bounds
  b.x = Math.max(left, Math.min(right, b.x))
  b.y = Math.max(top, Math.min(bottom, b.y))
}

export function resizeCharms(
  bodies: readonly CharmBody[],
  previous: LayoutMetrics,
  m: LayoutMetrics,
  placement: CharmPlacement,
) {
  const { room } = placement
  for (const b of bodies) {
    const prev = b.home
    b.home = getCharmHome(b.id, m)
    if (room) {
      ;[b.x, b.y] = getDockedPoint(b.orderIndex, room, m)
      b.vx = b.vy = 0
      b.size = m.dockSize
      continue
    }
    // Preserve manual placement relative to the new responsive anchor.
    if (!b.dragging) {
      b.x = b.home.x + (b.x - prev.x) * m.basinW / previous.basinW
      b.y = b.home.y + (b.y - prev.y) * m.basinH / previous.basinH
    }
    b.size = b.home.size
    constrainToPane(b)
  }
  if (placement.phase !== 'home') return

  // Each reset removes one offset. Its home may have been occupied by another cup.
  const blocked = (b: CharmBody) =>
    (b.x !== b.home.x || b.y !== b.home.y) && !canPlace(b, bodies, m, b.x, b.y)
  for (let b = bodies.find(blocked); b; b = bodies.find(blocked)) {
    b.x = b.home.x
    b.y = b.home.y
  }
}

function moveCharm(
  b: CharmBody,
  placement: CharmPlacement,
  m: LayoutMetrics,
  dt: number,
  reduced: boolean,
) {
  if (placement.room) {
    const [x, y] = getDockedPoint(b.orderIndex, placement.room, m)
    return approachPoint(b, x, y, dt, DOCK, reduced)
  }
  if (b.dragging) return true
  if (placement.phase === 'home') return false

  const moving = approachPoint(b, b.home.x, b.home.y, dt, RETURN, reduced)
  constrainToPane(b)
  return moving
}

export function stepCharms(
  bodies: readonly CharmBody[],
  placement: CharmPlacement,
  m: LayoutMetrics,
  dt: number,
  reduced: boolean,
) {
  let travelling = false
  let animating = false
  const lerp = reduced ? 1 : 1 - Math.exp(-SIZE_LERP_RATE * dt)
  for (const b of bodies) {
    const size = placement.room ? m.dockSize : b.home.size
    b.size += (size - b.size) * lerp
    if (Math.abs(size - b.size) < SIZE_SETTLE_EPS) b.size = size
    else animating = true

    if (placement.room || reduced) resetSuspension(b)
    else if (stepSuspension(b, dt)) animating = true

    if (moveCharm(b, placement, m, dt, reduced)) travelling = true
  }
  return { travelling, animating }
}
