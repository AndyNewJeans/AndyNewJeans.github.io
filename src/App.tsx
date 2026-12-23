import { useCallback, useEffect, useState } from 'react'
import { ChromeControls } from '@/components/ChromeControls'
import { OpticalWorld } from '@/components/OpticalWorld'
import { GlassToaster } from '@/components/liquid-glass/glass-toast'
import {
  ROOM_ORDER,
  UI_COPY,
  getRoomById,
  t,
  type RoomId,
} from '@/content/portfolio'
import { applyLang, detectInitialLang, type Lang } from '@/lib/i18n'
import {
  applyThemeMeta,
  getStoredThemePreference,
  subscribeThemeChanges,
  toggleThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/theme'

function parseHashRoom(): RoomId | null {
  const hash = window.location.hash.replace(/^#/, '')
  return ROOM_ORDER.includes(hash as RoomId) ? (hash as RoomId) : null
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => detectInitialLang())
  const [themePref, setThemePref] = useState<ThemePreference>(() =>
    getStoredThemePreference(),
  )
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    applyThemeMeta(getStoredThemePreference()),
  )
  const [activeRoom, setActiveRoom] = useState<RoomId | null>(() => parseHashRoom())

  const navigateRoom = useCallback((next: RoomId | null, pushHash = true) => {
    setActiveRoom(next)
    if (pushHash) {
      const targetHash = next ? `#${next}` : ''
      if (window.location.hash !== targetHash) {
        if (next) {
          window.location.hash = targetHash
        } else {
          try {
            window.history.replaceState(
              null,
              '',
              window.location.pathname + window.location.search,
            )
          } catch {
            window.location.hash = ''
          }
        }
      }
    }
  }, [])

  // Sync theme with OS changes and cross-tab storage
  useEffect(() => {
    applyThemeMeta(themePref)
    return subscribeThemeChanges((pref, nextResolved) => {
      setThemePref(pref)
      setResolvedTheme(nextResolved)
    })
  }, [themePref])

  // Sync language attribute
  useEffect(() => {
    applyLang(lang)
  }, [lang])

  // Update document title per room
  useEffect(() => {
    if (!activeRoom) {
      document.title = t(UI_COPY.siteTitle, lang)
    } else {
      const roomMeta = getRoomById(activeRoom)
      document.title = `${t(roomMeta.label, lang)} · ${t(UI_COPY.siteTitle, lang)}`
    }
  }, [activeRoom, lang])

  // Re-measure Liquid Glass lenses after theme or language changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      document.querySelectorAll<HTMLElement>('[data-glass-host]').forEach((el) => {
        el.dispatchEvent(new Event('glass-measure'))
      })
    }, 120)
    return () => window.clearTimeout(timer)
  }, [resolvedTheme, lang])

  useEffect(() => {
    const handleHashChange = () => {
      navigateRoom(parseHashRoom(), false)
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [navigateRoom])

  const handleToggleTheme = useCallback(() => {
    const next = toggleThemePreference(themePref)
    setThemePref(next.preference)
    setResolvedTheme(next.resolved)
  }, [themePref])

  const handleChangeLang = useCallback((nextLang: Lang) => {
    setLang(nextLang)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return
      }
      if (event.key === 'Escape' && activeRoom) {
        navigateRoom(null, true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeRoom, navigateRoom])

  return (
    <div
      className={`studio-app ${activeRoom ? 'in-room' : 'at-home'}`}
      data-room={activeRoom ?? 'home'}
    >
      <ChromeControls
        lang={lang}
        resolvedTheme={resolvedTheme}
        onGoHome={() => navigateRoom(null, true)}
        onToggleTheme={handleToggleTheme}
        onChangeLang={handleChangeLang}
      />

      <OpticalWorld
        lang={lang}
        resolvedTheme={resolvedTheme}
        activeRoom={activeRoom}
        onSelectRoom={(next) => navigateRoom(next, true)}
        onGoHome={() => navigateRoom(null, true)}
      />

      <GlassToaster side="top" align="end" offset={62} />
    </div>
  )
}
