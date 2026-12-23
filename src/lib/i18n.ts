export type Lang = 'en' | 'zh'

const STORAGE_KEY = 'andy-lang'

export function detectInitialLang(): Lang {
  const fromDataset = document.documentElement.dataset.lang
  if (fromDataset === 'zh' || fromDataset === 'en') return fromDataset

  const queryMatch = /[?&]lang=(zh|en)\b/.exec(window.location.search)
  if (queryMatch) return queryMatch[1] as Lang

  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'zh' || stored === 'en') return stored
  } catch {
    // Ignore storage failures.
  }

  const langs = navigator.languages ?? [navigator.language ?? '']
  for (const entry of langs) {
    const lower = entry.toLowerCase()
    if (/^zh\b/.test(lower)) return 'zh'
    if (/^en\b/.test(lower)) return 'en'
  }
  return 'en'
}

export function applyLang(lang: Lang): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en'
  document.documentElement.dataset.lang = lang
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // Ignore storage failures.
  }
}
