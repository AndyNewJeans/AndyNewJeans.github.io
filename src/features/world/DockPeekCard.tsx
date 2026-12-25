import type { CSSProperties } from 'react'
import { ROOM_REGISTRY, t, type Lang } from '@/domain'
import { RoomIcon } from '@/features/icons'
import type { DockPeekState } from './useBasinInput'

interface DockPeekCardProps {
  readonly peek: DockPeekState | null
  readonly lang: Lang
}

export function DockPeekCard({ peek, lang }: DockPeekCardProps) {
  if (!peek) return null
  const { id, visible, side, width, left, top } = peek
  const room = ROOM_REGISTRY[id]
  const style = {
    width,
    transform: `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) scale(${visible ? 1 : 0.96})`,
    '--peek-accent': room.accentHex,
  } as CSSProperties

  return (
    <div className={visible ? 'peek on' : 'peek'} data-side={side} style={style} aria-hidden="true">
      <span className="peek-icon">
        <RoomIcon id={id} className="size-9" />
      </span>
      <div className="peek-cap">
        <b>{t(room.label, lang)}</b>
        <span>{t(room.previewSub, lang)}</span>
      </div>
    </div>
  )
}
