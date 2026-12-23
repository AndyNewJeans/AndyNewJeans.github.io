import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { t, type Lang, type RoomDef, type RoomId } from '@/domain'

export interface ToyVesselProps {
  readonly room: RoomDef
  readonly lang: Lang
  readonly children: ReactNode
  readonly selected: boolean
  readonly dragging: boolean
  readonly setItemRef: (id: RoomId, el: HTMLDivElement | null) => void
  readonly setLensRef: (id: RoomId, el: HTMLButtonElement | null) => void
  readonly onPointerDown: (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => void
  readonly onPointerMove: (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => void
  readonly onPointerUp: (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => void
  readonly onPointerCancel: (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => void
  readonly onLostPointerCapture: (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => void
  readonly onActivateKey: (id: RoomId) => void
  readonly onHoverStart: (id: RoomId, target: HTMLButtonElement) => void
  readonly onHoverEnd: (id: RoomId) => void
  readonly onFocusChange: (id: RoomId, focused: boolean) => void
}

export function ToyVessel({
  room,
  lang,
  children,
  selected,
  dragging,
  setItemRef,
  setLensRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onLostPointerCapture,
  onActivateKey,
  onHoverStart,
  onHoverEnd,
  onFocusChange,
}: ToyVesselProps) {
  const { id } = room
  const labelText = t(room.label, lang)
  const subText = t(room.previewSub, lang)

  return (
    <div
      ref={(el) => setItemRef(id, el)}
      className={`glass-block-item toy-${id} ${dragging ? 'is-dragging' : ''} ${selected ? 'is-selected' : ''}`}
    >
      <div className="toy-vessel-wrap">
        <button
          ref={(el) => setLensRef(id, el)}
          type="button"
          className="glass-block-lens"
          aria-current={selected ? 'page' : undefined}
          aria-label={`${labelText} — ${subText}`}
          onPointerDown={(event) => onPointerDown(id, event)}
          onPointerMove={(event) => onPointerMove(id, event)}
          onPointerUp={(event) => onPointerUp(id, event)}
          onPointerCancel={(event) => onPointerCancel(id, event)}
          onLostPointerCapture={(event) => onLostPointerCapture(id, event)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onActivateKey(id)
            }
          }}
          onMouseEnter={(event) => onHoverStart(id, event.currentTarget)}
          onMouseLeave={() => onHoverEnd(id)}
          onFocus={() => onFocusChange(id, true)}
          onBlur={() => onFocusChange(id, false)}
        >
          {children}
        </button>
      </div>

      <span className="glass-block-label" aria-hidden="true">
        {labelText}
      </span>
    </div>
  )
}
