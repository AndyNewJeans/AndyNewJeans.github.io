import type { RoomId } from '@/domain'
import type { FrameSchedulerHandle, ToyMotionSnapshot } from '@/engine'

export interface ToyRendererProps {
  readonly id: RoomId
  readonly docked: boolean
  readonly reducedMotion: boolean
  readonly getMotion: (id: RoomId) => ToyMotionSnapshot
  readonly scheduler: FrameSchedulerHandle
}
