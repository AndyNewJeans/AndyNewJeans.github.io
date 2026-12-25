import type { FrameContext } from './types'

const PHASES = ['physics', 'dom', 'webgl'] as const
export type FramePhase = (typeof PHASES)[number]
type Tick = (frame: FrameContext) => boolean

const RESUME_DT = 1 / 60

interface FrameSchedulerOptions {
  readonly requestFrame?: (cb: FrameRequestCallback) => number
  readonly cancelFrame?: (id: number) => void
  readonly isHidden?: () => boolean
}

// A frame starts at the earliest requested phase and runs its dependents.
// For example, rain can keep drawing after the camera and charms settle.
export class FrameScheduler {
  private readonly options: FrameSchedulerOptions
  private readonly tasks = new Map<FramePhase, Tick>()
  private rafId: number | null = null
  private lastTime: number | null = null
  private firstPhase: number = PHASES.length
  private ticking = false
  private disposed = false

  constructor(options: FrameSchedulerOptions = {}) {
    this.options = options
  }

  register(phase: FramePhase, tick: Tick) {
    if (this.disposed) return () => {}
    if (!this.tasks.size) globalThis.document?.addEventListener('visibilitychange', this.onVisibility)
    this.tasks.set(phase, tick)
    this.wake(phase)
    return () => {
      if (this.tasks.get(phase) !== tick) return
      this.tasks.delete(phase)
      if (!this.tasks.size) this.stop()
    }
  }

  wake(phase: FramePhase = 'physics') {
    if (!this.tasks.size) return
    this.firstPhase = Math.min(this.firstPhase, PHASES.indexOf(phase))
    if (!this.ticking) this.schedule()
  }

  private schedule() {
    if (this.firstPhase === PHASES.length || this.rafId !== null || this.hidden()) return
    this.rafId = this.options.requestFrame
      ? this.options.requestFrame(this.frame)
      : globalThis.requestAnimationFrame?.(this.frame) ?? null
  }

  isRunning() { return this.rafId !== null }

  dispose() {
    this.disposed = true
    this.tasks.clear()
    this.stop()
  }

  private hidden() {
    return this.options.isHidden?.() ?? globalThis.document?.hidden ?? false
  }

  private pause() {
    if (this.rafId !== null) {
      if (this.options.cancelFrame) this.options.cancelFrame(this.rafId)
      else globalThis.cancelAnimationFrame?.(this.rafId)
      this.rafId = null
    }
    this.lastTime = null
  }

  private stop() {
    this.firstPhase = PHASES.length
    this.pause()
    globalThis.document?.removeEventListener('visibilitychange', this.onVisibility)
  }

  private readonly onVisibility = () => {
    if (this.hidden()) this.pause()
    else this.schedule()
  }

  private readonly frame = (now: number) => {
    this.rafId = null
    if (this.hidden() || !this.tasks.size) {
      this.lastTime = null
      return
    }

    const elapsed = this.lastTime === null ? RESUME_DT : (now - this.lastTime) / 1000
    this.lastTime = now
    const dt = Math.min(0.04, Math.max(0.001, elapsed))
    const frame: FrameContext = { now, dt }
    const first = this.firstPhase
    this.firstPhase = PHASES.length
    this.ticking = true
    try {
      for (let i = first; i < PHASES.length; i++) {
        const phase = PHASES[i]!
        if (this.tasks.get(phase)?.(frame)) this.wake(phase)
      }
    } finally {
      this.ticking = false
    }
    if (this.firstPhase === PHASES.length) this.lastTime = null
    else this.schedule()
  }
}
