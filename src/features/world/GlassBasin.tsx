import {
  useEffect,
  useMemo,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { ROOM_IDS, ROOM_REGISTRY, UI_COPY, t, type Lang, type RoomId } from '@/domain'
import type {
  BasinPointerState,
  FrameSchedulerHandle,
  PaneFrameInput,
  ToyMotionSnapshot,
} from '@/engine'
import type { ResolvedTheme } from '@/platform'
import type { WorldStageProps } from './types'
import { ToyVessel } from './ToyVessel'
import type { WorldPaneRenderProps } from './types'

export interface GlassBasinProps {
  readonly lang: Lang
  readonly resolvedTheme: ResolvedTheme
  readonly activeRoom: RoomId | null
  readonly hoveredRoom: RoomId | null
  readonly draggingId: RoomId | null
  readonly reducedMotion: boolean
  readonly compact: boolean
  readonly basinRadius: number
  readonly basinWrapRef: RefObject<HTMLDivElement | null>
  readonly headlineRef: RefObject<HTMLDivElement | null>
  readonly stageNavRef: RefObject<HTMLElement | null>
  readonly paneInputRef: RefObject<PaneFrameInput>
  readonly pointerStateRef: RefObject<Readonly<BasinPointerState>>
  readonly scheduler: FrameSchedulerHandle
  readonly getMotion: (id: RoomId) => ToyMotionSnapshot
  readonly setItemRef: (id: RoomId, el: HTMLDivElement | null) => void
  readonly setLensRef: (id: RoomId, el: HTMLButtonElement | null) => void
  readonly renderPane: (props: WorldPaneRenderProps) => ReactNode
  readonly renderCreature: WorldStageProps['renderCreature']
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
  readonly onToyPointerCancel: (
    id: RoomId,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => void
  readonly onToyLostPointerCapture: (
    id: RoomId,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => void
  readonly onToyActivateKey: (id: RoomId) => void
  readonly onToyHoverStart: (id: RoomId, target: HTMLButtonElement) => void
  readonly onToyHoverEnd: (id: RoomId) => void
  readonly onToyFocusChange: (id: RoomId, focused: boolean) => void
}

export function GlassBasin({
  lang,
  resolvedTheme,
  activeRoom,
  hoveredRoom,
  draggingId,
  reducedMotion,
  compact,
  basinRadius,
  basinWrapRef,
  headlineRef,
  stageNavRef,
  paneInputRef,
  pointerStateRef,
  scheduler,
  getMotion,
  setItemRef,
  setLensRef,
  renderPane,
  renderCreature,
  onGoHome,
  onDoubleClickBasin,
  onBasinPointerEnter,
  onBasinPointerMove,
  onBasinPointerLeave,
  onToyPointerDown,
  onToyPointerMove,
  onToyPointerUp,
  onToyPointerCancel,
  onToyLostPointerCapture,
  onToyActivateKey,
  onToyHoverStart,
  onToyHoverEnd,
  onToyFocusChange,
}: GlassBasinProps) {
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
        {renderPane({
          theme: resolvedTheme,
          docked: isDocked,
          reducedMotion,
          compact,
          basinRadius,
          headline: headlineSpec,
          inputRef: paneInputRef,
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
              selected={activeRoom === id}
              dragging={draggingId === id}
              setItemRef={setItemRef}
              setLensRef={setLensRef}
              onPointerDown={onToyPointerDown}
              onPointerMove={onToyPointerMove}
              onPointerUp={onToyPointerUp}
              onPointerCancel={onToyPointerCancel}
              onLostPointerCapture={onToyLostPointerCapture}
              onActivateKey={onToyActivateKey}
              onHoverStart={onToyHoverStart}
              onHoverEnd={onToyHoverEnd}
              onFocusChange={onToyFocusChange}
            >
              {renderCreature({
                id,
                night: resolvedTheme === 'dark',
                still: isDocked || reducedMotion,
                engaged: hoveredRoom === id,
                inputRef: paneInputRef,
                pointerRef: pointerStateRef,
                getMotion,
                scheduler,
              })}
            </ToyVessel>
          ))}
        </nav>
      </div>
    </div>
  )
}
