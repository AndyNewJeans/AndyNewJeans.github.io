import type { CharmBody } from './types'

// Two pivot points, measured in control heights from the cup to the eyelet
// and from the eyelet to the center of the acrylic. Mass is relative to the face.
const LINK = 0.17
const FACE = 0.345
const TOTAL_MASS = 1.1
const GRAVITY = 60
const LINK_INERTIA = TOTAL_MASS * LINK ** 2
const FACE_INERTIA = FACE ** 2 + 0.62 ** 2 / 6
const COUPLING = LINK * FACE
const DET = LINK_INERTIA * FACE_INERTIA - COUPLING ** 2

function applyImpulse(body: CharmBody, ring: number, face: number) {
  // Solve the coupled inertia matrix. A pull on the short link also moves the face.
  body.ringSpeed += (FACE_INERTIA * ring - COUPLING * face) / DET
  body.faceSpeed += (LINK_INERTIA * face - COUPLING * ring) / DET
}

export function setCupVelocity(body: CharmBody, vx: number, vy: number) {
  const dx = (vx - body.vx) / body.size
  const dy = (vy - body.vy) / body.size
  body.vx = vx
  body.vy = vy
  // The pliable suction stem absorbs part of the impulse at each change of speed.
  // The jump ring threads off-center, so even a vertical tug nudges the joint.
  const tangent = (angle: number) => 0.32 * (dx * Math.cos(angle) + dy * (Math.sin(angle) + 0.09))
  applyImpulse(body, TOTAL_MASS * LINK * tangent(body.ring), FACE * tangent(body.face))
}

export function resetSuspension(body: CharmBody) {
  body.pickedUp = false
  body.lift = body.liftSpeed = body.peelX = body.peelY = 0
  stopSwing(body)
}

function stopSwing(body: CharmBody) {
  body.ring = body.face = body.ringSpeed = body.faceSpeed = 0
}

// A damped rubber skirt first curls away from the pane, then briefly
// compresses past its resting height as it seats. Only the seal can compress.
function stepLift(body: CharmBody, dt: number): boolean {
  const target = body.pickedUp ? 1 : 0
  if (body.lift === target && body.liftSpeed === 0) return false
  const count = Math.ceil(dt * 160)
  const step = dt / count
  const damping = body.pickedUp ? 43 : 31
  for (let i = 0; i < count; i++) {
    body.liftSpeed += ((target - body.lift) * 910 - body.liftSpeed * damping) * step
    body.lift += body.liftSpeed * step
  }
  if (Math.abs(body.lift - target) > 0.002 || Math.abs(body.liftSpeed) > 0.035) return true
  body.lift = target
  body.liftSpeed = 0
  if (!target) body.peelX = body.peelY = 0
  return false
}

export function stepSuspension(body: CharmBody, dt: number): boolean {
  const lifting = stepLift(body, dt)
  return stepSwing(body, dt) || lifting
}

function stepSwing(body: CharmBody, dt: number): boolean {
  if (body.ring === 0 && body.face === 0 && body.ringSpeed === 0 && body.faceSpeed === 0) {
    return false
  }
  integrateSwing(body, dt)
  if (Math.abs(body.ring) + Math.abs(body.face) > 0.001 ||
      Math.abs(body.ringSpeed) + Math.abs(body.faceSpeed) > 0.012) return true
  stopSwing(body)
  return false
}

function integrateSwing(body: CharmBody, dt: number) {
  // Integrate both angles in the glass coordinate system. Short substeps keep
  // the light ring stable on slow frames and the second hinge dissipates energy.
  const count = Math.ceil(dt * 160)
  const step = dt / count
  const damping = Math.exp(-6.1 * step)
  for (let i = 0; i < count; i++) {
    const drag = 0.054 * (body.ringSpeed - body.faceSpeed)
    applyImpulse(
      body,
      step * (-TOTAL_MASS * LINK * GRAVITY * Math.sin(body.ring) - drag),
      step * (-FACE * GRAVITY * Math.sin(body.face) + drag),
    )
    body.ringSpeed *= damping
    body.faceSpeed *= damping
    body.ring += body.ringSpeed * step
    body.face += body.faceSpeed * step

    // The wire and the eyelet limit travel before the pendant can flip.
    if (Math.abs(body.ring) > 0.55) {
      body.ring = Math.sign(body.ring) * 0.55
      body.ringSpeed = 0
    }
    if (Math.abs(body.face) > 0.26) {
      body.face = Math.sign(body.face) * 0.26
      body.faceSpeed = 0
    }
  }
}
