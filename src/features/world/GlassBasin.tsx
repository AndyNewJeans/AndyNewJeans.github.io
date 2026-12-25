import { useMemo } from 'react'
import { GlassPane } from '@/adapters/GlassPane'
import { ROOM_LIST, ROOM_REGISTRY, UI_COPY, t } from '@/domain'
import type { LayoutMetrics } from '@/engine'
import { WindowCharm } from './WindowCharm'
import type { World, WorldStageProps } from './types'
import type { useBasinInput } from './useBasinInput'

interface GlassBasinProps extends Omit<WorldStageProps, 'onSelectRoom'> {
  readonly world: World
  readonly viewport: LayoutMetrics
  readonly reducedMotion: boolean
  readonly input: ReturnType<typeof useBasinInput>
}

export function GlassBasin({
  world: { dom, sim, scheduler },
  viewport,
  reducedMotion,
  lang,
  activeRoom,
  resolvedTheme,
  onGoHome,
  input,
}: GlassBasinProps) {
  const isDocked = activeRoom !== null

  const previewRoom =
    !isDocked && !input.dragging && input.hovered ? ROOM_REGISTRY[input.hovered] : null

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
      ref={dom.basin}
      className={`optical-basin-shell ${isDocked ? 'is-docked' : 'is-home'}`}
      onDoubleClick={event => {
        if (!isDocked && !(event.target as Element).closest('.glass-block-item, button')) {
          sim.triggerReturnHome()
          scheduler.wake()
        }
      }}
      onPointerLeave={input.hidePeek}
    >
      <div className="optical-basin relative isolate h-full w-full overflow-hidden">
        <GlassPane
          theme={resolvedTheme}
          docked={isDocked}
          reducedMotion={reducedMotion}
          compact={viewport.compact}
          basinRadius={viewport.basinRadius}
          headline={headlineSpec}
          input={sim.getPaneInput()}
          scheduler={scheduler}
        />

        {isDocked && (
          <button
            type="button"
            className="basin-return-hitarea"
            aria-label={t(UI_COPY.homeAria, lang)}
            onClick={onGoHome}
          />
        )}

        <div
          ref={dom.headline}
          className="stage-center"
          aria-hidden={isDocked}
          inert={isDocked}
        >
          <h1 className="stage-title">{centerTitle}</h1>
          <p className="stage-sub">{centerSub}</p>
        </div>

        <nav
          id="stage-nav"
          tabIndex={-1}
          className="glass-blocks-layer"
          aria-label={t(UI_COPY.stageNavAria, lang)}
        >
          {ROOM_LIST.map(room => (
            <WindowCharm
              key={room.id}
              room={room}
              lang={lang}
              refs={dom.rooms[room.id]}
              docked={isDocked}
              dragging={input.dragging === room.id}
              selected={activeRoom === room.id}
              events={input.bind(room.id)}
            />
          ))}
        </nav>
      </div>
    </div>
  )
}
