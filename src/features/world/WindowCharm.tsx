import type { ButtonHTMLAttributes, CSSProperties } from 'react'
import { t, type Lang, type RoomDef } from '@/domain'
import { CUP_RADIUS } from '@/engine'
import { RoomIcon } from '@/features/icons'
import type { RoomRefs } from './worldDom'

const mount = { '--pin-y': `${CUP_RADIUS * 100}%` } as CSSProperties

interface CharmProps {
  readonly room: RoomDef
  readonly lang: Lang
  readonly refs: RoomRefs
  readonly docked: boolean
  readonly dragging: boolean
  readonly selected: boolean
  readonly events: ButtonHTMLAttributes<HTMLButtonElement>
}

export function WindowCharm({ room, lang, refs, docked, dragging, selected, events }: CharmProps) {
  const label = t(room.label, lang)
  return (
    <div
      ref={refs.item}
      className={`glass-block-item toy-${room.id} ${dragging ? 'is-dragging' : ''} ${selected ? 'is-selected' : ''}`}
      data-docked={docked}
    >
      <button
        ref={refs.button}
        type="button"
        className="glass-block-lens"
        aria-current={selected ? 'page' : undefined}
        aria-label={`${label} — ${t(room.previewSub, lang)}`}
        {...events}
      >
        <span className="window-charm" style={mount} aria-hidden="true">
          <img className="charm-cup" src="/charms/cup.svg" alt="" draggable={false} />
          <span className="charm-cone" />
          <span className="charm-suspension">
            <RoomIcon id={room.id} className="charm-face" />
            <img className="charm-ring" src="/charms/ring.svg" alt="" draggable={false} />
          </span>
        </span>
      </button>
      <span className="glass-block-label" aria-hidden="true">{label}</span>
    </div>
  )
}
