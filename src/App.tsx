import { useCallback, useEffect, useRef, useState } from 'react'
import {
  GlassCopyAction,
  GlassNotifications,
  GlassSegmented,
  GlassSurface,
  GlassSwitch,
  measureGlassHost,
  notifyError,
  notifySuccess,
  scheduleGlassMeasureAll,
} from '@/adapters/liquid-glass'
import { ROOM_REGISTRY, UI_COPY, t, type CopyTargetKind, type RoomId } from '@/domain'
import { ChromeControls } from '@/features/chrome'
import { RoomShell } from '@/features/rooms'
import { Specimen } from '@/features/specimens'
import { WorldStage, type WorldStageHandle } from '@/features/world'
import { WiredGlassGarden } from '@/graphics/garden'
import { useLang, useRoomRouter, useTheme } from '@/platform'

function useIsCompactViewport(): boolean {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 860 : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const media = window.matchMedia('(max-width: 859px)')
    const sync = () => setCompact(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  return compact
}

export default function App() {
  const { lang, setLang } = useLang()
  const { resolvedTheme, toggleTheme } = useTheme()
  const { activeRoom, selectRoom, goHome } = useRoomRouter()
  const compact = useIsCompactViewport()

  const stageRef = useRef<WorldStageHandle | null>(null)
  const prevMeasureKeyRef = useRef(`${resolvedTheme}:${lang}`)

  // Keep document title synchronized with active room and language
  useEffect(() => {
    if (!activeRoom) {
      document.title = t(UI_COPY.siteTitle, lang)
      return
    }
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
      const title =
        kind === 'email' ? UI_COPY.copiedEmailToastTitle : UI_COPY.copiedToastTitle
      void notifySuccess(t(title, lang), value)
    },
    [lang],
  )

  const handleCopyError = useCallback(
    (_error: unknown, kind: CopyTargetKind = 'github') => {
      const title =
        kind === 'email'
          ? UI_COPY.copyEmailErrorToastTitle
          : UI_COPY.copyErrorToastTitle
      void notifyError(t(title, lang))
    },
    [lang],
  )

  const handleSelectRoom = useCallback(
    (room: RoomId) => {
      selectRoom(room)
    },
    [selectRoom],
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
        onSelectRoom={handleSelectRoom}
        onGoHome={goHome}
        onMeasureGlassHost={measureGlassHost}
        renderGarden={(props) => <WiredGlassGarden {...props} />}
        renderGlassSurface={(props) => <GlassSurface {...props} />}
        renderSpecimen={(id, className) => (
          <Specimen id={id} {...(className !== undefined ? { className } : {})} />
        )}
        renderRoom={(props) => (
          <RoomShell
            {...props}
            renderCopyAction={(copyProps) => <GlassCopyAction {...copyProps} />}
            onCopySuccess={handleCopySuccess}
            onCopyError={handleCopyError}
          />
        )}
      />

      <GlassNotifications side="top" align="end" offset={62} />
    </div>
  )
}
