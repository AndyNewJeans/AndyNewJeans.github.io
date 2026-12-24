import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { useMediaQuery } from './media'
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

function readPreference<T extends string>(key: string, choices: readonly T[]): T | 'system' {
  try {
    const stored = window.localStorage.getItem(key)
    return choices.find(value => value === stored) ?? 'system'
  } catch {
    return 'system'
  }
}

const THEMES = ['light', 'dark'] as const
const LANGUAGES = ['en', 'zh'] as const

// A tab keeps its local choice even if the browser refuses storage access.
// A query override applies only until the next local or cross-tab choice.
function usePreference<T extends string>(
  key: string,
  choices: readonly T[],
  initialOverride?: () => T | null,
) {
  const [preference, setPreference] = useState(() => readPreference(key, choices))
  const [override, setOverride] = useState<T | null>(initialOverride ?? null)

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return
      setOverride(null)
      setPreference(readPreference(key, choices))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key, choices])

  const select = useCallback((value: T | 'system') => {
    try {
      if (value === 'system') window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, value)
    } catch {
      // The in-memory preference remains usable in restricted browsers.
    }
    setOverride(null)
    setPreference(value)
  }, [key])

  return { preference, override, select }
}

function applyThemeToDocument(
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
  const { preference, select } = usePreference(THEME_STORAGE_KEY, THEMES)
  const systemTheme = useMediaQuery('(prefers-color-scheme: dark)') ? 'dark' : 'light'
  const resolvedTheme = preference === 'system' ? systemTheme : preference

  useLayoutEffect(() => {
    applyThemeToDocument(preference, resolvedTheme)
  }, [preference, resolvedTheme])

  const toggleTheme = useCallback(() => {
    const target = resolvedTheme === 'dark' ? 'light' : 'dark'
    select(target === systemTheme ? 'system' : target)
  }, [resolvedTheme, systemTheme, select])

  return { preference, resolvedTheme, setThemePreference: select, toggleTheme }
}

function readQueryLang(search?: string): Lang | null {
  const target =
    search ?? (typeof window !== 'undefined' ? window.location.search : '')
  const match = /[?&]lang=(zh|en)\b/.exec(target)
  return match ? (match[1] as Lang) : null
}

function detectBrowserLang(): Lang {
  if (typeof navigator === 'undefined') return 'en'
  const langs = navigator.languages ?? [navigator.language ?? '']
  for (const entry of langs) {
    const lower = String(entry).toLowerCase()
    if (/^zh\b/.test(lower)) return 'zh'
    if (/^en\b/.test(lower)) return 'en'
  }
  return 'en'
}

function applyLangToDocument(lang: Lang): void {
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
  const { preference, override, select } = usePreference(LANG_STORAGE_KEY, LANGUAGES, readQueryLang)
  const [browserLang] = useState(detectBrowserLang)
  const lang = override ?? (preference === 'system' ? browserLang : preference)

  useLayoutEffect(() => {
    applyLangToDocument(lang)
  }, [lang])

  const resetLangPreference = useCallback(() => select('system'), [select])
  return { preference, lang, setLang: select, resetLangPreference }
}
