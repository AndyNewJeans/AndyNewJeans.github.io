import { useEffect, useRef } from 'react'
import {
  GlassNotifications,
  scheduleGlassMeasureAll,
} from '@/adapters/liquid-glass'
import { ROOM_REGISTRY, UI_COPY, t } from '@/domain'
import { COMPACT_MEDIA_QUERY } from '@/engine'
import { ChromeControls } from '@/features/chrome'
import { WorldStage } from '@/features/world'
import { useLang, useRoomRouter, useTheme, useMediaQuery } from '@/platform'

export default function App() {
  const { lang, setLang } = useLang()
  const { resolvedTheme, toggleTheme } = useTheme()
  const { activeRoom, selectRoom, goHome } = useRoomRouter()
  const compact = useMediaQuery(COMPACT_MEDIA_QUERY)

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
      />

      <WorldStage
        lang={lang}
        resolvedTheme={resolvedTheme}
        activeRoom={activeRoom}
        onSelectRoom={selectRoom}
        onGoHome={goHome}
      />

      <GlassNotifications side="top" align={compact ? 'center' : 'end'} offset={62} />
    </div>
  )
}
