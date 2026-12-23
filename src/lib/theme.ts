export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'andy-color-scheme'

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function getStoredThemePreference(): ThemePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (value === 'light' || value === 'dark') return value
  } catch {
    // Ignore storage access failures in restricted environments.
  }
  return 'system'
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  return pref === 'system' ? getSystemTheme() : pref
}

export function applyThemeMeta(pref: ThemePreference): ResolvedTheme {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
  const content = pref === 'system' ? 'light dark' : pref
  if (meta) {
    meta.content = content
  }
  const resolved = resolveTheme(pref)
  // Sync [data-theme="dark" | "light"] for Tailwind v4 @custom-variant dark & liquid-glass WebGL engine
  document.documentElement.dataset.theme = resolved
  return resolved
}

export function toggleThemePreference(currentPref: ThemePreference): {
  preference: ThemePreference
  resolved: ResolvedTheme
} {
  const currentResolved = resolveTheme(currentPref)
  const target: ResolvedTheme = currentResolved === 'dark' ? 'light' : 'dark'
  const system = getSystemTheme()

  const nextPref: ThemePreference = target === system ? 'system' : target
  try {
    if (nextPref === 'system') {
      localStorage.removeItem(STORAGE_KEY)
    } else {
      localStorage.setItem(STORAGE_KEY, nextPref)
    }
  } catch {
    // Theme still applies in-memory even if persistence is blocked.
  }

  const resolved = applyThemeMeta(nextPref)
  return { preference: nextPref, resolved }
}

export function subscribeThemeChanges(
  onUpdate: (preference: ThemePreference, resolved: ResolvedTheme) => void,
): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)')

  const handleMedia = () => {
    const pref = getStoredThemePreference()
    onUpdate(pref, applyThemeMeta(pref))
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return
    const pref = getStoredThemePreference()
    onUpdate(pref, applyThemeMeta(pref))
  }

  media.addEventListener('change', handleMedia)
  window.addEventListener('storage', handleStorage)

  return () => {
    media.removeEventListener('change', handleMedia)
    window.removeEventListener('storage', handleStorage)
  }
}
