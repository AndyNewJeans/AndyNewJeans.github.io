import { GlassSegmented, GlassSwitch } from '@/adapters/liquid-glass'
import { focusContent } from '../focusContent'
import { UI_COPY, t, type Lang } from '@/domain'
import type { ResolvedTheme } from '@/platform'

export interface ChromeControlsProps {
  readonly lang: Lang
  readonly resolvedTheme: ResolvedTheme
  readonly onGoHome: () => void
  readonly onToggleTheme: () => void
  readonly onChangeLang: (lang: Lang) => void
}

const LANG_OPTIONS = [
  { value: 'en', label: 'EN' },
  { value: 'zh', label: '中' },
] as const

export function ChromeControls({
  lang,
  resolvedTheme,
  onGoHome,
  onToggleTheme,
  onChangeLang,
}: ChromeControlsProps) {
  const isDark = resolvedTheme === 'dark'

  return (
    <header className="chrome-bar">
      <a
        href="#skip-main"
        className="skip-link visually-hidden"
        onClick={(event) => {
          event.preventDefault()
          focusContent()
        }}
      >
        {t(UI_COPY.skipToContent, lang)}
      </a>

      <button
        id="logo"
        type="button"
        className="brand-mark"
        onClick={onGoHome}
        aria-label={t(UI_COPY.homeAria, lang)}
      >
        <span className="brand-word">Andy</span>
      </button>

      <div className="chrome-actions">
        <GlassSegmented
          aria-label={t(UI_COPY.langGroupAria, lang)}
          size="sm"
          value={lang}
          onValueChange={onChangeLang}
          options={LANG_OPTIONS}
          highlightClassName="bg-white shadow-xs dark:bg-neutral-700"
          className="chrome-lang-tabs"
        />

        <div className="chrome-theme-control">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            className={`chrome-theme-icon ${!isDark ? 'on' : ''}`}
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2.5 12h2M19.5 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>

          <div className="chrome-switch-wrap">
            <GlassSwitch
              size="sm"
              checked={isDark}
              theme={resolvedTheme}
              color="#3a4f5e"
              label={t(isDark ? UI_COPY.themeToLight : UI_COPY.themeToDark, lang)}
              onChange={checked => { if (checked !== isDark) onToggleTheme() }}
            />
          </div>

          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`chrome-theme-icon ${isDark ? 'on' : ''}`}
            aria-hidden="true"
          >
            <path d="M20.2 14.5A8 8 0 0 1 9.5 3.8a8.4 8.4 0 1 0 10.7 10.7Z" />
          </svg>
        </div>
      </div>
    </header>
  )
}
