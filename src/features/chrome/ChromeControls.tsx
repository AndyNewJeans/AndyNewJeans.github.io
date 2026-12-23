import type { ReactNode } from 'react'
import type {
  GlassSegmentedOption,
  GlassSegmentedProps,
  GlassSwitchProps,
} from '@/adapters/liquid-glass/types'
import { UI_COPY, t, type Lang } from '@/domain'
import type { ResolvedTheme } from '@/platform'

export interface ChromeControlsProps {
  readonly lang: Lang
  readonly resolvedTheme: ResolvedTheme
  readonly onGoHome: () => void
  readonly onToggleTheme: () => void
  readonly onChangeLang: (lang: Lang) => void
  readonly onSkipToContent: () => void
  readonly renderLangControl?: (props: GlassSegmentedProps<Lang>) => ReactNode
  readonly renderThemeSwitch?: (props: GlassSwitchProps) => ReactNode
}

const LANG_OPTIONS: readonly GlassSegmentedOption<Lang>[] = [
  { value: 'en', label: 'EN' },
  { value: 'zh', label: '中' },
]

function DefaultSegmentedControl({
  options,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  className,
}: GlassSegmentedProps<Lang>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`chrome-lang-fallback ${className ?? ''}`.trim()}
    >
      {options.map((opt) => {
        const checked = opt.value === value
        return (
          <label
            key={opt.value}
            className={`chrome-lang-option ${checked ? 'is-selected' : ''}`}
          >
            <input
              type="radio"
              name="chrome-lang"
              value={opt.value}
              checked={checked}
              onChange={() => onValueChange(opt.value)}
              className="visually-hidden"
            />
            {opt.label}
          </label>
        )
      })}
    </div>
  )
}

function DefaultThemeSwitch({ checked, onChange, label }: GlassSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="chrome-switch-fallback"
      onClick={() => onChange(!checked)}
    />
  )
}

export function ChromeControls({
  lang,
  resolvedTheme,
  onGoHome,
  onToggleTheme,
  onChangeLang,
  onSkipToContent,
  renderLangControl,
  renderThemeSwitch,
}: ChromeControlsProps) {
  const isDark = resolvedTheme === 'dark'

  const langProps: GlassSegmentedProps<Lang> = {
    'aria-label': t(UI_COPY.langGroupAria, lang),
    size: 'sm',
    value: lang,
    onValueChange: onChangeLang,
    options: LANG_OPTIONS,
    highlightClassName: 'bg-white shadow-xs dark:bg-neutral-700',
    className: 'chrome-lang-tabs',
  }

  const switchProps: GlassSwitchProps = {
    size: 'sm',
    checked: isDark,
    theme: resolvedTheme,
    color: '#3a4f5e',
    label: isDark ? t(UI_COPY.themeToLight, lang) : t(UI_COPY.themeToDark, lang),
    onChange: (nextChecked) => {
      if (nextChecked !== isDark) {
        onToggleTheme()
      }
    },
  }

  return (
    <header className="chrome-bar">
      <a
        href="#skip-main"
        className="skip-link visually-hidden"
        onClick={(event) => {
          event.preventDefault()
          onSkipToContent()
        }}
      >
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
        {renderLangControl ? (
          renderLangControl(langProps)
        ) : (
          <DefaultSegmentedControl {...langProps} />
        )}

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
            {renderThemeSwitch ? (
              renderThemeSwitch(switchProps)
            ) : (
              <DefaultThemeSwitch {...switchProps} />
            )}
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
