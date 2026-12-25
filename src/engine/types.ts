import type { RoomId } from '@/domain'
import type { MovingPoint } from './spring'

export interface LayoutMetrics {
  readonly w: number
  readonly h: number
  readonly compact: boolean
  readonly basinW: number
  readonly basinH: number
  readonly basinRadius: number
  readonly basinYOffset: number
  readonly dockH: number
  readonly dockV: number
  readonly topChrome: number
  readonly rimGap: number
  readonly dockSize: number
}

export interface BasinBounds {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

export interface CharmHome {
  readonly x: number
  readonly y: number
  readonly size: number
  readonly bounds: BasinBounds
}

export interface CharmBody extends MovingPoint {
  readonly id: RoomId
  readonly orderIndex: number
  size: number
  home: CharmHome
  pickedUp: boolean
  lift: number
  liftSpeed: number
  peelX: number
  peelY: number
  ring: number
  face: number
  ringSpeed: number
  faceSpeed: number
  dragging: boolean
}

export type CharmPlacement =
  | { readonly phase: 'home' | 'returning'; readonly room: null }
  | { readonly phase: 'docked'; readonly room: RoomId }

export interface CupContact {
  readonly id: RoomId
  // Center and contact radius in CSS pixels relative to the basin.
  x: number
  y: number
  radius: number
  dragging: boolean
}

export interface PaneFrameInput {
  basinWidth: number
  basinHeight: number
  readonly cups: readonly CupContact[]
}

export interface FrameContext {
  readonly now: number
  readonly dt: number
}
