import { useCallback, useEffect, useRef, useState } from 'react'
import type { Lang } from '@/domain'
import {
  LANG_STORAGE_KEY,
  THEME_BG_DARK,
  THEME_BG_LIGHT,
  THEME_STORAGE_KEY,
} from './bootConfig'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'
export type LangPreference = 'system' | Lang

export function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (raw === 'light' || raw === 'dark') return raw
  } catch {
    // Ignore storage failures in restricted environments.
  }
  return 'system'
}

export function resolveTheme(
  preference: ThemePreference,
  systemTheme: ResolvedTheme = getSystemTheme(),
): ResolvedTheme {
  return preference === 'system' ? systemTheme : preference
}

export function applyThemeToDocument(
  preference: ThemePreference,
  resolved: ResolvedTheme,
): void {
  if (typeof document === 'undefined') return

  document.documentElement.dataset.theme = resolved

  const colorSchemeMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  )
  if (colorSchemeMeta) {
    colorSchemeMeta.content = preference === 'system' ? 'light dark' : preference
  }

  const themeBg = resolved === 'dark' ? THEME_BG_DARK : THEME_BG_LIGHT
  const themeColorMetas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  )
  for (const meta of themeColorMetas) {
    meta.content = themeBg
  }
}

export interface ThemeState {
  readonly preference: ThemePreference
  readonly resolvedTheme: ResolvedTheme
  readonly setThemePreference: (next: ThemePreference) => void
  readonly toggleTheme: () => void
}

export function useTheme(): ThemeState {
  const [preference, setPreference] = useState<ThemePreference>(() =>
    readStoredThemePreference(),
  )
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() =>
    getSystemTheme(),
  )

  const resolvedTheme = resolveTheme(preference, systemTheme)

  const prefRef = useRef(preference)
  const systemRef = useRef(systemTheme)

  useEffect(() => {
    prefRef.current = preference
    systemRef.current = systemTheme
    applyThemeToDocument(preference, resolvedTheme)
  }, [preference, systemTheme, resolvedTheme])

  // Single mount subscription for OS color-scheme changes & cross-tab storage sync
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')

    const handleMediaChange = (event: MediaQueryListEvent) => {
      const nextSystem: ResolvedTheme = event.matches ? 'dark' : 'light'
      systemRef.current = nextSystem
      setSystemTheme(nextSystem)
      applyThemeToDocument(prefRef.current, resolveTheme(prefRef.current, nextSystem))
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return
      const nextPref = readStoredThemePreference()
      prefRef.current = nextPref
      setPreference(nextPref)
      applyThemeToDocument(nextPref, resolveTheme(nextPref, systemRef.current))
    }

    media.addEventListener('change', handleMediaChange)
    window.addEventListener('storage', handleStorage)

    return () => {
      media.removeEventListener('change', handleMediaChange)
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  const setThemePreference = useCallback((next: ThemePreference) => {
    try {
      if (next === 'system') {
        window.localStorage.removeItem(THEME_STORAGE_KEY)
      } else {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      }
    } catch {
      // Theme still applies in-memory if storage is blocked.
    }
    prefRef.current = next
    setPreference(next)
    applyThemeToDocument(next, resolveTheme(next, systemRef.current))
  }, [])

  const toggleTheme = useCallback(() => {
    const currentResolved = resolveTheme(prefRef.current, systemRef.current)
    const target: ResolvedTheme = currentResolved === 'dark' ? 'light' : 'dark'
    const nextPref: ThemePreference = target === systemRef.current ? 'system' : target
    setThemePreference(nextPref)
  }, [setThemePreference])

  return {
    preference,
    resolvedTheme,
    setThemePreference,
    toggleTheme,
  }
}

export function readQueryLang(search?: string): Lang | null {
  const target =
    search ?? (typeof window !== 'undefined' ? window.location.search : '')
  const match = /[?&]lang=(zh|en)\b/.exec(target)
  return match ? (match[1] as Lang) : null
}

export function readStoredLangPreference(): LangPreference {
  if (typeof window === 'undefined') return 'system'
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY)
    if (raw === 'en' || raw === 'zh') return raw
  } catch {
    // Ignore storage failures in restricted environments.
  }
  return 'system'
}

export function detectBrowserLang(): Lang {
  if (typeof navigator === 'undefined') return 'en'
  const langs = navigator.languages ?? [navigator.language ?? '']
  for (const entry of langs) {
    const lower = String(entry).toLowerCase()
    if (/^zh\b/.test(lower)) return 'zh'
    if (/^en\b/.test(lower)) return 'en'
  }
  return 'en'
}

export function resolveLang(
  preference: LangPreference,
  queryOverride: Lang | null,
  browserLang: Lang = detectBrowserLang(),
): Lang {
  if (queryOverride !== null) return queryOverride
  return preference === 'system' ? browserLang : preference
}

export function applyLangToDocument(lang: Lang): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en'
  document.documentElement.dataset.lang = lang
}

export interface LangState {
  readonly preference: LangPreference
  readonly lang: Lang
  readonly setLang: (next: Lang) => void
  readonly resetLangPreference: () => void
}

export function useLang(): LangState {
  const [preference, setPreference] = useState<LangPreference>(() =>
    readStoredLangPreference(),
  )
  const [queryOverride, setQueryOverride] = useState<Lang | null>(() =>
    readQueryLang(),
  )
  const [browserLang] = useState<Lang>(() => detectBrowserLang())

  const lang = resolveLang(preference, queryOverride, browserLang)

  // Sync DOM attributes only — never clobber localStorage on mount or ?lang= override.
  useEffect(() => {
    applyLangToDocument(lang)
  }, [lang])

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== LANG_STORAGE_KEY && event.key !== null) return
      const nextPref = readStoredLangPreference()
      setPreference(nextPref)
      setQueryOverride(null)
    }

    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const setLang = useCallback((next: Lang) => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next)
    } catch {
      // Language still applies in-memory if storage is blocked.
    }
    setQueryOverride(null)
    setPreference(next)
    applyLangToDocument(next)
  }, [])

  const resetLangPreference = useCallback(() => {
    try {
      window.localStorage.removeItem(LANG_STORAGE_KEY)
    } catch {
      // Ignore storage failures.
    }
    setQueryOverride(null)
    setPreference('system')
  }, [])

  return {
    preference,
    lang,
    setLang,
    resetLangPreference,
  }
}
