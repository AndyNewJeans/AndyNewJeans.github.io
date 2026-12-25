import type { Lang, RoomId } from '@/domain'
import type { FrameScheduler, WorldSimulation } from '@/engine'
import type { ResolvedTheme } from '@/platform'
import type { WorldDom } from './worldDom'

export interface World {
  readonly sim: WorldSimulation
  readonly scheduler: FrameScheduler
  readonly dom: WorldDom
}

export interface WorldStageProps {
  readonly lang: Lang
  readonly resolvedTheme: ResolvedTheme
  readonly activeRoom: RoomId | null
  readonly onSelectRoom: (room: RoomId) => void
  readonly onGoHome: () => void
}
