import type { RoomId } from '@/domain'
import { getBasinBounds, getDockedPoint, getHomePoint, getToyShape } from './layout'
import type { LayoutMetrics, ToyBody } from './types'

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

export function advanceSpringAxis(
  pos: number,
  vel: number,
  target: number,
  omega: number,
  dt: number,
): readonly [number, number] {
  const nextVel = vel + (omega * omega * (target - pos) - 2 * omega * vel) * dt
  return [pos + nextVel * dt, nextVel]
}

export function resizeBody(
  b: ToyBody,
  previous: LayoutMetrics,
  m: LayoutMetrics,
  room: RoomId | null,
) {
  const shape = getToyShape(b.id, m)
  const [hx, hy] = getHomePoint(b.id, m)
  // Preserve manual placement as an offset from the new responsive anchor.
  if (room === null && !b.dragging) {
    b.x = hx + (b.x - b.homeX) * m.basinW / previous.basinW
    b.y = hy + (b.y - b.homeY) * m.basinH / previous.basinH
  }
  b.homeW = shape.w
  b.homeH = shape.h
  b.homeRadius = shape.radius
  b.homeX = hx
  b.homeY = hy

  if (room !== null) {
    const [dx, dy] = getDockedPoint(b.orderIndex, room, m)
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
}

export function stepDockedToys(
  bodies: readonly ToyBody[],
  room: RoomId,
  m: LayoutMetrics,
  safeDt: number,
  reducedMotion: boolean,
): boolean {
  const sizeLerp = reducedMotion ? 1 : 1 - Math.exp(-SIZE_LERP_RATE * safeDt)
  let anyToyActive = false

  for (const b of bodies) {
    const [tx, ty] = getDockedPoint(b.orderIndex, room, m)
    if (reducedMotion) {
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
  return anyToyActive
}

export function stepFreeToys(
  bodies: readonly ToyBody[],
  metrics: LayoutMetrics,
  safeDt: number,
  reducedMotion: boolean,
  returning: boolean,
) {
  const sizeLerp = reducedMotion ? 1 : 1 - Math.exp(-SIZE_LERP_RATE * safeDt)
  let allReturned = returning
  let anyToyActive = false

  for (const b of bodies) {
    lerpBodyToHomeSize(b, sizeLerp)
    if (b.dragging) {
      allReturned = false
      anyToyActive = true
      continue
    }

    const moved = returning
      ? stepReturningBody(b, safeDt, reducedMotion)
      : stepCoastingBody(b, safeDt)
    if (moved) {
      if (returning) allReturned = false
      anyToyActive = true
    }

    clampBodyToBounds(metrics, b, true)
    if (b.w !== b.homeW || b.h !== b.homeH || b.vx !== 0 || b.vy !== 0) {
      anyToyActive = true
    }
  }

  if (resolvePairwiseCollisions(metrics, bodies)) {
    anyToyActive = true
  }

  for (const b of bodies) {
    clampBodyToBounds(metrics, b, false)
  }
  return { moving: anyToyActive, returning: returning && !allReturned }
}

function lerpBodyToHomeSize(b: ToyBody, sizeLerp: number): void {
  b.w += (b.homeW - b.w) * sizeLerp
  b.h += (b.homeH - b.h) * sizeLerp
  if (Math.abs(b.homeW - b.w) < SIZE_SETTLE_EPS) b.w = b.homeW
  if (Math.abs(b.homeH - b.h) < SIZE_SETTLE_EPS) b.h = b.homeH
}

function stepReturningBody(b: ToyBody, safeDt: number, reducedMotion: boolean): boolean {
  if (reducedMotion) {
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

function stepCoastingBody(b: ToyBody, safeDt: number): boolean {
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

function clampBodyToBounds(metrics: LayoutMetrics, b: ToyBody, bounce: boolean): void {
  const bounds = getBasinBounds(metrics, b.homeW, b.homeH)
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

function resolvePairwiseCollisions(metrics: LayoutMetrics, bodies: readonly ToyBody[]): boolean {
  const gapPad = metrics.compact ? 12 : 22
  let collided = false

  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]
    if (!a) continue
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]
      if (!b) continue
      if (resolveBodyPair(metrics, a, b, gapPad)) {
        collided = true
      }
    }
  }
  return collided
}

function resolveBodyPair(metrics: LayoutMetrics, a: ToyBody, b: ToyBody, gapPad: number): boolean {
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
    clampBodyToBounds(metrics, free, false)
    // If the wall blocks separation, slide around the held creature along the wall.
    const gapX = free.x - held.x
    const gapY = free.y - held.y
    if (Math.hypot(gapX, gapY) < minDist - 0.001) {
      if (Math.abs(gapX) < Math.abs(nx * minDist) - 0.001) {
        const direction = held.y < metrics.basinH / 2 ? 1 : -1
        free.y = held.y + direction * Math.sqrt(minDist ** 2 - gapX ** 2)
      } else {
        const direction = held.x < metrics.basinW / 2 ? 1 : -1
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
