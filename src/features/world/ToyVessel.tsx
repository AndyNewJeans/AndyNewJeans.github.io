import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import type { GlassSurfaceProps } from '@/adapters/liquid-glass/types'
import { t, type Lang, type RoomDef, type RoomId } from '@/domain'
import type { FrameSchedulerHandle, ToyMotionSnapshot } from '@/engine'
import type { ResolvedTheme } from '@/platform'
import { TOY_RENDERERS } from './toys'

export interface ToyVesselProps {
  readonly room: RoomDef
  readonly lang: Lang
  readonly theme: ResolvedTheme
  readonly docked: boolean
  readonly glassLive: boolean
  readonly selected: boolean
  readonly dragging: boolean
  readonly rippling: boolean
  readonly reducedMotion: boolean
  readonly scheduler: FrameSchedulerHandle
  readonly getMotion: (id: RoomId) => ToyMotionSnapshot
  readonly setItemRef: (id: RoomId, el: HTMLDivElement | null) => void
  readonly setLensRef: (id: RoomId, el: HTMLButtonElement | null) => void
  readonly renderGlassSurface: (props: GlassSurfaceProps) => ReactNode
  readonly onPointerDown: (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => void
  readonly onPointerMove: (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => void
  readonly onPointerUp: (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => void
  readonly onActivateKey: (id: RoomId) => void
  readonly onHoverStart: (id: RoomId, target: HTMLButtonElement) => void
  readonly onHoverEnd: (id: RoomId) => void
  readonly onFocusChange: (id: RoomId, focused: boolean) => void
}

export function ToyVessel({
  room,
  lang,
  theme,
  docked,
  glassLive,
  selected,
  dragging,
  rippling,
  reducedMotion,
  scheduler,
  getMotion,
  setItemRef,
  setLensRef,
  renderGlassSurface,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onActivateKey,
  onHoverStart,
  onHoverEnd,
  onFocusChange,
}: ToyVesselProps) {
  const { id, toy, accentHex } = room
  const ToyContent = TOY_RENDERERS[id]
  const labelText = t(room.label, lang)
  const subText = t(room.previewSub, lang)

  return (
    <div
      ref={(el) => setItemRef(id, el)}
      className={`glass-block-item toy-${id} ${dragging ? 'is-dragging' : ''} ${selected ? 'is-selected' : ''}`}
      style={{ '--block-accent': accentHex } as CSSProperties}
    >
      <div className="toy-vessel-wrap">
        <span className="toy-floor-shadow" aria-hidden="true" />

        {rippling && <span className="toy-launch-ripple" aria-hidden="true" />}

        {toy.hasLoupeLug && (
          <span className="loupe-handle-lug" aria-hidden="true">
            <i />
          </span>
        )}

        <button
          ref={(el) => setLensRef(id, el)}
          type="button"
          data-glass-host=""
          className={`glass-block-lens ${toy.isDome ? 'is-dome' : ''} ${selected ? 'is-selected' : ''}`}
          aria-current={selected ? 'page' : undefined}
          aria-label={`${labelText} — ${subText}`}
          onPointerDown={(event) => onPointerDown(id, event)}
          onPointerMove={(event) => onPointerMove(id, event)}
          onPointerUp={(event) => onPointerUp(id, event)}
          onPointerCancel={(event) => onPointerUp(id, event)}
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
          {renderGlassSurface({
            preset: toy.opticsPreset,
            theme,
            blur: toy.blur,
            tint: toy.tint[theme],
            backdrop: '.optical-basin',
            except: '.glass-block-item',
            live: glassLive,
            swell: true,
            pull: false,
          })}
          <div className="toy-inner-stage">
            <ToyContent
              id={id}
              docked={docked}
              reducedMotion={reducedMotion}
              getMotion={getMotion}
              scheduler={scheduler}
            />
          </div>
        </button>
      </div>

      <span className="glass-block-label" aria-hidden="true">
        {labelText}
      </span>
    </div>
  )
}
