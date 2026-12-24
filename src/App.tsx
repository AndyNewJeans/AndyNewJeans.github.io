import { useCallback, useEffect, useRef } from 'react'
import {
  GlassCopyAction,
  GlassNotifications,
  GlassSegmented,
  GlassSwitch,
  notifyError,
  notifySuccess,
  scheduleGlassMeasureAll,
} from '@/adapters/liquid-glass'
import {
  COPY_TARGETS,
  ROOM_REGISTRY,
  UI_COPY,
  t,
  type CopyTargetKind,
} from '@/domain'
import { COMPACT_MEDIA_QUERY } from '@/engine'
import { ChromeControls } from '@/features/chrome'
import { RoomShell } from '@/features/rooms'
import { Specimen } from '@/features/specimens'
import { WorldStage, type WorldStageHandle } from '@/features/world'
import type { RoomRenderProps } from '@/features/world/types'
import { GlassCreature } from '@/adapters/GlassCreature'
import { GlassPane } from '@/graphics/pane'
import { useLang, useRoomRouter, useTheme, useMediaQuery } from '@/platform'

export default function App() {
  const { lang, setLang } = useLang()
  const { resolvedTheme, toggleTheme } = useTheme()
  const { activeRoom, selectRoom, goHome } = useRoomRouter()
  const compact = useMediaQuery(COMPACT_MEDIA_QUERY)

  const stageRef = useRef<WorldStageHandle | null>(null)
  const prevMeasureKeyRef = useRef(`${resolvedTheme}:${lang}`)

  // Keep document title synchronized with active room and language
  useEffect(() => {
    if (!activeRoom) {
      document.title = t(UI_COPY.siteTitle, lang)
      return
    }
    const fonts = document.getElementById('room-fonts')
    if (fonts && !fonts.hasAttribute('href')) fonts.setAttribute('href', fonts.dataset.href!)
    const roomDef = ROOM_REGISTRY[activeRoom]
    document.title = `${t(roomDef.label, lang)} · ${t(UI_COPY.siteTitle, lang)}`
  }, [activeRoom, lang])

  // Coalesced double-rAF Liquid Glass re-measure only after theme/lang changes post-mount
  useEffect(() => {
    const nextKey = `${resolvedTheme}:${lang}`
    if (prevMeasureKeyRef.current === nextKey) return
    prevMeasureKeyRef.current = nextKey
    return scheduleGlassMeasureAll()
  }, [resolvedTheme, lang])

  const handleSkipToContent = useCallback(() => {
    if (activeRoom) {
      stageRef.current?.focusActiveRoomHeading()
    } else {
      stageRef.current?.focusStageNav()
    }
  }, [activeRoom])

  const handleCopySuccess = useCallback(
    (value: string, kind: CopyTargetKind = 'github') => {
      void notifySuccess(t(COPY_TARGETS[kind].successToastTitle, lang), value)
    },
    [lang],
  )

  const handleCopyError = useCallback(
    (_error: unknown, kind: CopyTargetKind = 'github') => {
      void notifyError(t(COPY_TARGETS[kind].errorToastTitle, lang))
    },
    [lang],
  )

  const renderRoom = useCallback(
    (props: RoomRenderProps) => (
      <RoomShell
        {...props}
        renderCopyAction={(copyProps) => <GlassCopyAction {...copyProps} />}
        onCopySuccess={handleCopySuccess}
        onCopyError={handleCopyError}
      />
    ),
    [handleCopySuccess, handleCopyError],
  )

  const chromeBackdrop =
    activeRoom !== null && ROOM_REGISTRY[activeRoom].side === 'bottom' && !compact
      ? 'basin'
      : 'canvas'

  return (
    <div
      className={`studio-app ${activeRoom ? 'in-room' : ''}`.trim()}
      data-room={activeRoom ?? 'home'}
      data-chrome-backdrop={chromeBackdrop}
    >
      <ChromeControls
        lang={lang}
        resolvedTheme={resolvedTheme}
        onGoHome={goHome}
        onToggleTheme={toggleTheme}
        onChangeLang={setLang}
        onSkipToContent={handleSkipToContent}
        renderLangControl={(props) => <GlassSegmented {...props} />}
        renderThemeSwitch={(props) => <GlassSwitch {...props} />}
      />

      <WorldStage
        stageRef={stageRef}
        lang={lang}
        resolvedTheme={resolvedTheme}
        activeRoom={activeRoom}
        onSelectRoom={selectRoom}
        onGoHome={goHome}
        renderPane={(props) => <GlassPane {...props} />}
        renderCreature={(props) => <GlassCreature {...props} />}
        renderSpecimen={(id, className) => (
          <Specimen id={id} {...(className !== undefined ? { className } : {})} />
        )}
        renderRoom={renderRoom}
      />

      <GlassNotifications side="top" align={compact ? 'center' : 'end'} offset={62} />
    </div>
  )
}
