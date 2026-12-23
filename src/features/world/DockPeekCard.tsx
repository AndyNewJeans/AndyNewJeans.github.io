import type { CSSProperties, ReactNode } from 'react'
import { ROOM_REGISTRY, t, type Lang, type RoomId, type RoomSide } from '@/domain'
import { computePeekPosition } from '@/engine'
import type { DockPeekState } from './types'

export interface DockPeekCardProps {
  readonly peek: DockPeekState | null
  readonly activeRoom: RoomId | null
  readonly compact: boolean
  readonly viewportW: number
  readonly viewportH: number
  readonly lang: Lang
  readonly renderSpecimen: (id: RoomId, className?: string) => ReactNode
}

export function DockPeekCard({
  peek,
  activeRoom,
  compact,
  viewportW,
  viewportH,
  lang,
  renderSpecimen,
}: DockPeekCardProps) {
  if (compact || !peek) {
    return null
  }

  const peekRoom = ROOM_REGISTRY[peek.id]
  const peekVisible = Boolean(activeRoom && peek.visible && peek.id !== activeRoom)
  const activeSide: RoomSide = activeRoom ? ROOM_REGISTRY[activeRoom].side : 'top'
  const pos = computePeekPosition({
    x: peek.x,
    y: peek.y,
    basinLeft: peek.basinLeft,
    basinRight: peek.basinRight,
    basinTop: peek.basinTop,
    basinBottom: peek.basinBottom,
    activeSide,
    viewportW,
    viewportH,
  })

  return (
    <div
      className={`peek ${peekVisible ? 'on' : ''}`}
      data-side={pos.side}
      style={
        {
          transform: `translate3d(${pos.left.toFixed(1)}px, ${pos.top.toFixed(1)}px, 0) scale(${peekVisible ? 1 : 0.96})`,
          '--peek-accent': peekRoom.accentHex,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      <span
        className="peek-specimen"
        style={{ '--peek-accent': peekRoom.accentHex } as CSSProperties}
      >
        {renderSpecimen(peekRoom.id, 'size-9')}
      </span>
      <div className="peek-cap">
        <b>{t(peekRoom.label, lang)}</b>
        <span>{t(peekRoom.previewSub, lang)}</span>
      </div>
    </div>
  )
}
