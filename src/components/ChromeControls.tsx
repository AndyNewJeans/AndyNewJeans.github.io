import { Switch } from '@/components/liquid-glass/controls/Switch'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { UI_COPY, t } from '@/content/portfolio'
import type { Lang } from '@/lib/i18n'
import type { ResolvedTheme } from '@/lib/theme'

interface ChromeControlsProps {
  lang: Lang
  resolvedTheme: ResolvedTheme
  onGoHome: () => void
  onToggleTheme: () => void
  onChangeLang: (lang: Lang) => void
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
      <a href="#stage-nav" className="skip-link visually-hidden">
        {t(UI_COPY.skipToContent, lang)}
      </a>

      {/* Minimal borderless wordmark home trigger */}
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
        {/* Verbatim WebGL2 Liquid Glass segmented control for EN / 中 */}
        <GlassTabs<Lang>
          aria-label={t(UI_COPY.langGroupAria, lang)}
          size="sm"
          value={lang}
          onValueChange={onChangeLang}
          options={LANG_OPTIONS}
          highlightClassName="bg-white shadow-xs dark:bg-neutral-700"
          className="chrome-lang-tabs"
        />

        {/* Verbatim WebGL2 swelling Liquid Glass Switch for Day / Night */}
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
            <Switch
              size="sm"
              checked={isDark}
              theme={resolvedTheme}
              color="#3a4f5e"
              label={isDark ? t(UI_COPY.themeToLight, lang) : t(UI_COPY.themeToDark, lang)}
              onChange={(nextChecked) => {
                if (nextChecked !== isDark) {
                  onToggleTheme()
                }
              }}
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
