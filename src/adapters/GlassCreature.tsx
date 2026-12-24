import { useEffect, useRef, type RefObject } from 'react'
import type { RoomId } from '@/domain'
import type {
  BasinPointerState,
  FrameSchedulerHandle,
  PaneFrameInput,
  ToyMotionSnapshot,
} from '@/engine/types'
import { eyeOpening, type Pose } from '@/graphics/creatures/pose'
import { acquireStudio, SIZE } from '@/graphics/creatures/studio'

export interface CreatureProps {
  readonly id: RoomId
  readonly night: boolean
  readonly engaged: boolean
  readonly still: boolean
  readonly inputRef: RefObject<PaneFrameInput>
  readonly pointerRef: RefObject<Readonly<BasinPointerState>>
  readonly getMotion: (id: RoomId) => ToyMotionSnapshot
  readonly scheduler: FrameSchedulerHandle
}

// Angular inertia while dragging. The envelope and stones continue swinging after release.
const response: Record<RoomId, number> = {
  about: 10,
  'ai-rag': 18,
  'order-flow': 15,
  analytics: 9,
  stack: 7,
}

export function GlassCreature({
  id,
  night,
  engaged,
  still,
  inputRef,
  pointerRef,
  getMotion,
  scheduler,
}: CreatureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const studioRef = useRef<ReturnType<typeof acquireStudio>>(null)
  useEffect(
    () => () => {
      studioRef.current?.release()
      studioRef.current = null
    },
    [],
  )
  const settings = useRef({ night, engaged })
  useEffect(() => {
    settings.current = { night, engaged }
    scheduler.wake()
  }, [night, engaged, scheduler])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || still) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const studio = (studioRef.current ??= acquireStudio())
    if (!studio) return
    const pose: Pose = {
      id,
      night: settings.current.night,
      time: 0,
      active: 0,
      look: 0,
      roll: 0,
      pitch: 0,
      swing: 0,
    }
    const input = inputRef.current
    const emitter = input.toys.find((toy) => toy.id === id)
    let opening = eyeOpening(id, settings.current.night, settings.current.engaged)
    let angularSpeed = 0
    let lastPaint = -1
    let ready = false
    let wasMoving = false
    const unregister = scheduler.register({
      id: 'creature:' + id,
      phase: 'toys',
      tick({ dt, elapsed, reducedMotion }) {
        if (reducedMotion) return false
        const { vx, vy, dragging } = getMotion(id)
        const { engaged: over, night: dark } = settings.current
        const active = over || dragging
        const ease = 1 - Math.exp(-response[id] * dt)
        const pointer = pointerRef.current
        const tracking = id === 'about' && pointer.inside && emitter
        const x = tracking ? pointer.nx - emitter.nx : 0
        const y = tracking ? pointer.ny - emitter.ny : 0
        const look = tracking ? Math.tanh((y + 0.57 * x) * 4) : 0
        const target = eyeOpening(id, dark, active)
        const changingEyes = Math.abs(target - opening) > 0.002
        opening = changingEyes ? opening + (target - opening) * (1 - Math.exp(-15 * dt)) : target
        const moving =
          changingEyes ||
          active ||
          pose.active > 0.002 ||
          Math.abs(vx) + Math.abs(vy) > 1 ||
          Math.abs(angularSpeed) > 0.03 ||
          Math.abs(pose.pitch) + Math.abs(pose.roll) > 0.002 ||
          Math.abs(look - pose.look) > 0.002
        pose.active += ((active ? 1 : 0) - pose.active) * ease
        pose.look += (look - pose.look) * ease
        pose.roll += (0.24 * Math.tanh(vx / 720) - pose.roll) * ease
        pose.pitch += (-0.18 * Math.tanh(vy / 720) - pose.pitch) * ease
        angularSpeed += (110 * (pose.roll * 1.6 - pose.swing) - 9 * angularSpeed) * dt
        pose.swing += angularSpeed * dt
        pose.time += dt * (dark && !active ? 0.38 : 1)
        // Resting bee and ladybird poses have no time-dependent joints.
        const idleInterval = dark ? 0.15 : 0.08
        const resting = ready && !moving && !wasMoving && pose.night === dark
        wasMoving = moving
        if (resting) {
          if (id === 'ai-rag' || id === 'analytics' || elapsed - lastPaint < idleInterval) return false
        }
        pose.night = dark
        lastPaint = elapsed
        const painted = studio.draw(ctx, pose, opening)
        if (painted !== ready) {
          ready = painted
          canvas.dataset.ready = String(ready)
        }
        return moving
      },
    })
    return unregister
  }, [id, still, inputRef, pointerRef, getMotion, scheduler])

  return (
    <span className="creature" aria-hidden="true">
      {!still && <canvas ref={canvasRef} width={SIZE} height={SIZE} />}
      <img src={`/creatures/${id}.webp`} alt="" draggable={false} />
    </span>
  )
}
