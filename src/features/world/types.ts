import type { ReactNode, Ref, RefObject } from 'react'
import type { GlassSurfaceProps } from '@/adapters/liquid-glass/types'
import type { Lang, RoomId } from '@/domain'
import type { FrameSchedulerHandle, GardenFrameInput } from '@/engine'
import type { ResolvedTheme } from '@/platform'

export interface DockPeekState {
  readonly id: RoomId
  readonly x: number
  readonly y: number
  readonly basinLeft: number
  readonly basinRight: number
  readonly basinTop: number
  readonly basinBottom: number
  readonly visible: boolean
}

export interface WorldGardenRenderProps {
  readonly theme: ResolvedTheme
  readonly docked: boolean
  readonly reducedMotion: boolean
  readonly headline: {
    readonly title: string
    readonly subtitle: string
    readonly lang: Lang
  }
  readonly inputRef: RefObject<GardenFrameInput>
  readonly scheduler: FrameSchedulerHandle
}

export interface RoomRenderProps {
  readonly room: RoomId
  readonly active: boolean
  readonly settled: boolean
  readonly lang: Lang
  readonly headingRef: (el: HTMLHeadingElement | null) => void
  readonly onSelectRoom: (room: RoomId) => void
}

export interface WorldStageHandle {
  focusActiveRoomHeading(): boolean
  focusStageNav(): boolean
}

export interface WorldStageProps {
  readonly lang: Lang
  readonly resolvedTheme: ResolvedTheme
  readonly activeRoom: RoomId | null
  readonly onSelectRoom: (room: RoomId) => void
  readonly onGoHome: () => void
  readonly renderGarden: (props: WorldGardenRenderProps) => ReactNode
  readonly renderGlassSurface: (props: GlassSurfaceProps) => ReactNode
  readonly renderSpecimen: (id: RoomId, className?: string) => ReactNode
  readonly renderRoom: (props: RoomRenderProps) => ReactNode
  readonly onMeasureGlassHost?: (el: HTMLElement) => void
  readonly stageRef?: Ref<WorldStageHandle>
}
