import type { ClarityAuraSpec, RoomId } from '@/domain'

export interface LayoutMetrics {
  readonly w: number
  readonly h: number
  readonly compact: boolean
  readonly basinW: number
  readonly basinH: number
  readonly basinYOffset: number
  readonly dockH: number
  readonly dockV: number
  readonly topChrome: number
  readonly rimGap: number
  readonly dockSize: number
}

export interface ToyBody {
  readonly id: RoomId
  readonly orderIndex: number
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  homeW: number
  homeH: number
  homeRadius: number
  homeX: number
  homeY: number
  readonly phase: number
  readonly speed: number
  dragging: boolean
}

export type WorldPhase = 'home' | 'returning' | 'docked'

export interface ToyMotionSnapshot {
  readonly id: RoomId
  readonly vx: number
  readonly vy: number
  readonly dragging: boolean
  readonly docked: boolean
}

export interface GardenToyEmitter {
  readonly id: RoomId
  nx: number
  ny: number
  rx: number
  ry: number
  dragging: boolean
  readonly clarityAura?: ClarityAuraSpec
}

export interface GardenFrameInput {
  pointerNx: number
  pointerNy: number
  prevPointerNx: number
  prevPointerNy: number
  pointerInside: boolean
  pointerSeq: number
  readonly toys: readonly GardenToyEmitter[]
}

export type FramePhase = 'physics' | 'toys' | 'dom' | 'webgl'

export interface FrameContext {
  readonly now: number
  readonly dt: number
  readonly elapsed: number
  readonly reducedMotion: boolean
}

export interface FrameTask {
  readonly id: string
  readonly phase: FramePhase
  readonly tick: (ctx: FrameContext) => boolean
}

export interface FrameSchedulerHandle {
  register(task: FrameTask): () => void
  wake(): void
  setReducedMotion(reduced: boolean): void
  isRunning(): boolean
  dispose(): void
}
