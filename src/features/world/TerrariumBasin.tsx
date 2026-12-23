import {
  useEffect,
  useMemo,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import type { GlassSurfaceProps } from '@/adapters/liquid-glass/types'
import { ROOM_IDS, ROOM_REGISTRY, UI_COPY, t, type Lang, type RoomId } from '@/domain'
import type { FrameSchedulerHandle, GardenFrameInput, ToyMotionSnapshot } from '@/engine'
import type { ResolvedTheme } from '@/platform'
import { ToyVessel } from './ToyVessel'
import type { WorldGardenRenderProps } from './types'

export interface TerrariumBasinProps {
  readonly lang: Lang
  readonly resolvedTheme: ResolvedTheme
  readonly activeRoom: RoomId | null
  readonly hoveredRoom: RoomId | null
  readonly draggingId: RoomId | null
  readonly ripplingId: RoomId | null
  readonly glassLive: boolean
  readonly reducedMotion: boolean
  readonly basinWrapRef: RefObject<HTMLDivElement | null>
  readonly headlineRef: RefObject<HTMLDivElement | null>
  readonly stageNavRef: RefObject<HTMLElement | null>
  readonly gardenInputRef: RefObject<GardenFrameInput>
  readonly scheduler: FrameSchedulerHandle
  readonly getMotion: (id: RoomId) => ToyMotionSnapshot
  readonly setItemRef: (id: RoomId, el: HTMLDivElement | null) => void
  readonly setLensRef: (id: RoomId, el: HTMLButtonElement | null) => void
  readonly renderGarden: (props: WorldGardenRenderProps) => ReactNode
  readonly renderGlassSurface: (props: GlassSurfaceProps) => ReactNode
  readonly onGoHome: () => void
  readonly onDoubleClickBasin: () => void
  readonly onBasinPointerEnter: () => void
  readonly onBasinPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void
  readonly onBasinPointerLeave: () => void
  readonly onToyPointerDown: (
    id: RoomId,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => void
  readonly onToyPointerMove: (
    id: RoomId,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => void
  readonly onToyPointerUp: (
    id: RoomId,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => void
  readonly onToyActivateKey: (id: RoomId) => void
  readonly onToyHoverStart: (id: RoomId, target: HTMLButtonElement) => void
  readonly onToyHoverEnd: (id: RoomId) => void
  readonly onToyFocusChange: (id: RoomId, focused: boolean) => void
}

export function TerrariumBasin({
  lang,
  resolvedTheme,
  activeRoom,
  hoveredRoom,
  draggingId,
  ripplingId,
  glassLive,
  reducedMotion,
  basinWrapRef,
  headlineRef,
  stageNavRef,
  gardenInputRef,
  scheduler,
  getMotion,
  setItemRef,
  setLensRef,
  renderGarden,
  renderGlassSurface,
  onGoHome,
  onDoubleClickBasin,
  onBasinPointerEnter,
  onBasinPointerMove,
  onBasinPointerLeave,
  onToyPointerDown,
  onToyPointerMove,
  onToyPointerUp,
  onToyActivateKey,
  onToyHoverStart,
  onToyHoverEnd,
  onToyFocusChange,
}: TerrariumBasinProps) {
  const isDocked = activeRoom !== null

  useEffect(() => {
    if (headlineRef.current) {
      headlineRef.current.inert = isDocked
    }
  }, [headlineRef, isDocked])

  useEffect(() => {
    const shell = basinWrapRef.current
    if (!shell) return

    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest('.glass-block-item, button')) return
      if (isDocked) onGoHome()
    }
    const onDblClick = (event: MouseEvent) => {
      if ((event.target as Element).closest('.glass-block-item, button')) return
      if (!isDocked) onDoubleClickBasin()
    }

    shell.addEventListener('click', onClick)
    shell.addEventListener('dblclick', onDblClick)
    return () => {
      shell.removeEventListener('click', onClick)
      shell.removeEventListener('dblclick', onDblClick)
    }
  }, [basinWrapRef, isDocked, onGoHome, onDoubleClickBasin])

  const previewRoom =
    !isDocked && !draggingId && hoveredRoom ? ROOM_REGISTRY[hoveredRoom] : null

  const centerTitle = t(previewRoom ? previewRoom.label : UI_COPY.heroTitle, lang)
  const centerSub = t(
    previewRoom ? previewRoom.previewSub : UI_COPY.heroSubtitle,
    lang,
  )
  const headlineSpec = useMemo(
    () => ({ title: centerTitle, subtitle: centerSub, lang }),
    [centerTitle, centerSub, lang],
  )

  return (
    <div
      ref={basinWrapRef}
      className={`optical-basin-shell ${isDocked ? 'is-docked' : 'is-home'}`}
      onPointerEnter={onBasinPointerEnter}
      onPointerMove={onBasinPointerMove}
      onPointerLeave={onBasinPointerLeave}
    >
      <div className="optical-basin relative isolate h-full w-full overflow-hidden">
        {renderGarden({
          theme: resolvedTheme,
          docked: isDocked,
          reducedMotion,
          headline: headlineSpec,
          inputRef: gardenInputRef,
          scheduler,
        })}

        {isDocked && (
          <button
            type="button"
            className="basin-return-hitarea"
            aria-label={t(UI_COPY.homeAria, lang)}
            onClick={onGoHome}
          />
        )}

        <div
          ref={headlineRef}
          className="stage-center"
          aria-hidden={isDocked}
          inert={isDocked}
        >
          <h1 className="stage-title">{centerTitle}</h1>
          <p className="stage-sub">{centerSub}</p>
        </div>

        <nav
          ref={stageNavRef}
          id="stage-nav"
          tabIndex={-1}
          className="glass-blocks-layer"
          aria-label={t(UI_COPY.stageNavAria, lang)}
        >
          {ROOM_IDS.map((id) => (
            <ToyVessel
              key={id}
              room={ROOM_REGISTRY[id]}
              lang={lang}
              theme={resolvedTheme}
              docked={isDocked}
              glassLive={glassLive}
              selected={activeRoom === id}
              dragging={draggingId === id}
              rippling={ripplingId === id}
              reducedMotion={reducedMotion}
              scheduler={scheduler}
              getMotion={getMotion}
              setItemRef={setItemRef}
              setLensRef={setLensRef}
              renderGlassSurface={renderGlassSurface}
              onPointerDown={onToyPointerDown}
              onPointerMove={onToyPointerMove}
              onPointerUp={onToyPointerUp}
              onActivateKey={onToyActivateKey}
              onHoverStart={onToyHoverStart}
              onHoverEnd={onToyHoverEnd}
              onFocusChange={onToyFocusChange}
            />
          ))}
        </nav>
      </div>
    </div>
  )
}
