import type { FrameContext, FramePhase, FrameSchedulerHandle, FrameTask } from './types'

const FRAME_PHASE_ORDER: readonly FramePhase[] = ['physics', 'toys', 'dom', 'webgl']

const MIN_FRAME_DT = 0.001
const MAX_FRAME_DT = 0.04
const NOMINAL_RESUME_DT = 1 / 60

export interface FrameSchedulerOptions {
  readonly reducedMotion?: boolean
  readonly requestFrame?: (cb: FrameRequestCallback) => number
  readonly cancelFrame?: (id: number) => void
  readonly isHidden?: () => boolean
}

export class FrameScheduler implements FrameSchedulerHandle {
  private readonly buckets: Record<FramePhase, Map<string, FrameTask>> = {
    physics: new Map(),
    toys: new Map(),
    dom: new Map(),
    webgl: new Map(),
  }

  private readonly requestFrameImpl: ((cb: FrameRequestCallback) => number) | null
  private readonly cancelFrameImpl: ((id: number) => void) | null
  private readonly isHiddenImpl: (() => boolean) | null

  private rafId: number | null = null
  private lastTime: number | null = null
  private elapsed = 0
  private reducedMotion: boolean
  private inTick = false
  private wokenDuringTick = false
  private pendingWakeOnVisible = false
  private visibilityAttached = false
  private disposed = false

  constructor(options: FrameSchedulerOptions = {}) {
    this.reducedMotion = options.reducedMotion ?? false
    this.requestFrameImpl = options.requestFrame ?? null
    this.cancelFrameImpl = options.cancelFrame ?? null
    this.isHiddenImpl = options.isHidden ?? null
  }

  register(task: FrameTask): () => void {
    if (this.disposed) {
      return () => {}
    }

    const bucket = this.buckets[task.phase]
    bucket.set(task.id, task)
    this.attachVisibility()
    this.wake()

    return () => {
      if (bucket.get(task.id) === task) {
        bucket.delete(task.id)
      }
      if (!this.hasTasks()) {
        this.stopLoop()
        this.detachVisibility()
      }
    }
  }

  wake(): void {
    if (this.disposed || !this.hasTasks()) return
    if (this.isDocumentHidden()) {
      this.pendingWakeOnVisible = true
      return
    }
    if (this.inTick) {
      this.wokenDuringTick = true
      return
    }
    if (this.rafId !== null) return
    this.scheduleNextFrame()
  }

  setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return
    this.reducedMotion = reduced
    this.wake()
  }

  isRunning(): boolean {
    return this.rafId !== null
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.pendingWakeOnVisible = false
    this.stopLoop()
    this.detachVisibility()
    for (const phase of FRAME_PHASE_ORDER) {
      this.buckets[phase].clear()
    }
  }

  private hasTasks(): boolean {
    for (const phase of FRAME_PHASE_ORDER) {
      if (this.buckets[phase].size > 0) return true
    }
    return false
  }

  private isDocumentHidden(): boolean {
    if (this.isHiddenImpl) return this.isHiddenImpl()
    return typeof document !== 'undefined' && document.hidden === true
  }

  private scheduleNextFrame(): void {
    const req =
      this.requestFrameImpl ??
      (typeof globalThis.requestAnimationFrame === 'function'
        ? (cb: FrameRequestCallback) => globalThis.requestAnimationFrame(cb)
        : null)
    if (!req) return
    this.rafId = req(this.handleFrame)
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      const cancel =
        this.cancelFrameImpl ??
        (typeof globalThis.cancelAnimationFrame === 'function'
          ? (id: number) => globalThis.cancelAnimationFrame(id)
          : null)
      cancel?.(this.rafId)
      this.rafId = null
    }
    this.lastTime = null
  }

  private readonly handleVisibilityChange = (): void => {
    if (this.disposed) return
    if (this.isDocumentHidden()) {
      if (this.rafId !== null || this.inTick) {
        this.pendingWakeOnVisible = true
      }
      this.stopLoop()
    } else {
      // Reset lastTime on visibility resume so dt never spikes across hidden intervals.
      this.lastTime = null
      if (this.pendingWakeOnVisible && this.hasTasks()) {
        this.pendingWakeOnVisible = false
        this.wake()
      }
    }
  }

  private attachVisibility(): void {
    if (this.visibilityAttached || typeof document === 'undefined') return
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
    this.visibilityAttached = true
  }

  private detachVisibility(): void {
    if (!this.visibilityAttached || typeof document === 'undefined') return
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    this.visibilityAttached = false
  }

  private runPhaseBuckets(ctx: FrameContext): boolean {
    let keepRunning = false
    for (const phase of FRAME_PHASE_ORDER) {
      const bucket = this.buckets[phase]
      if (bucket.size === 0) continue
      for (const task of Array.from(bucket.values())) {
        if (bucket.get(task.id) === task && task.tick(ctx)) {
          keepRunning = true
        }
      }
    }
    return keepRunning
  }

  private readonly handleFrame = (now: number): void => {
    this.rafId = null
    if (this.disposed || !this.hasTasks()) {
      this.lastTime = null
      return
    }
    if (this.isDocumentHidden()) {
      this.pendingWakeOnVisible = true
      this.lastTime = null
      return
    }

    const rawDt =
      this.lastTime === null ? NOMINAL_RESUME_DT : (now - this.lastTime) / 1000
    const dt = Math.min(MAX_FRAME_DT, Math.max(MIN_FRAME_DT, rawDt))
    this.lastTime = now
    this.elapsed += dt

    this.inTick = true
    this.wokenDuringTick = false
    let keepRunning = false
    try {
      keepRunning = this.runPhaseBuckets({
        now,
        dt,
        elapsed: this.elapsed,
        reducedMotion: this.reducedMotion,
      })
    } finally {
      this.inTick = false
    }

    if (this.disposed || !this.hasTasks()) {
      this.lastTime = null
      return
    }

    const shouldContinue = keepRunning || this.wokenDuringTick
    if (this.isDocumentHidden()) {
      this.pendingWakeOnVisible = shouldContinue
      this.lastTime = null
      return
    }

    if (shouldContinue) {
      this.scheduleNextFrame()
    } else {
      // Auto-sleep at 0 fps until explicitly woken.
      this.lastTime = null
    }
  }
}

export function createFrameScheduler(
  options?: FrameSchedulerOptions,
): FrameSchedulerHandle {
  return new FrameScheduler(options)
}
