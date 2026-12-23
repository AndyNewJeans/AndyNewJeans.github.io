import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { GlassCopyActionProps } from '@/adapters/liquid-glass/types'
import {
  ABOUT_COPY,
  GITHUB_DISPLAY_URL,
  GITHUB_HANDLE,
  GITHUB_URL,
  UI_COPY,
  t,
  type Lang,
} from '@/domain'
import { GitHubIcon } from '@/features/specimens'
import { useClipboardCopy } from '../hooks/useClipboardCopy'

export interface GithubCardTrayProps {
  readonly lang: Lang
  readonly renderCopyAction?: (props: GlassCopyActionProps) => ReactNode
  readonly onCopySuccess?: (url: string) => void
  readonly onCopyError?: (error: unknown) => void
}

function resolveFallbackLabels(
  status: 'idle' | 'pending' | 'success' | 'error',
  idleLabel: ReactNode,
  pendingLabel: ReactNode,
  successLabel: ReactNode,
  errorLabel: ReactNode,
): { readonly visible: ReactNode; readonly announcement: ReactNode } {
  if (status === 'pending') return { visible: pendingLabel, announcement: '' }
  if (status === 'success') return { visible: successLabel, announcement: successLabel }
  if (status === 'error') {
    return { visible: errorLabel ?? idleLabel, announcement: errorLabel ?? '' }
  }
  return { visible: idleLabel, announcement: '' }
}

function DefaultCopyAction({
  idleLabel,
  pendingLabel,
  successLabel,
  errorLabel,
  onCopy,
  onCopyError,
  resetAfter = 2200,
  className,
}: GlassCopyActionProps) {
  const [status, setStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle')
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleClick = async () => {
    if (status === 'pending') return
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setStatus('pending')
    try {
      await onCopy()
      setStatus('success')
      if (resetAfter > 0) {
        timerRef.current = window.setTimeout(() => {
          setStatus('idle')
          timerRef.current = null
        }, resetAfter)
      }
    } catch (error) {
      setStatus('error')
      onCopyError?.(error)
    }
  }

  const { visible, announcement } = resolveFallbackLabels(
    status,
    idleLabel,
    pendingLabel,
    successLabel,
    errorLabel,
  )

  return (
    <span className="about-copy-fallback-wrap">
      <button
        type="button"
        className={`about-copy-fallback ${className ?? ''}`.trim()}
        data-state={status}
        aria-busy={status === 'pending'}
        onClick={() => {
          void handleClick()
        }}
      >
        {visible}
      </button>
      <output className="visually-hidden">{announcement}</output>
    </span>
  )
}

export function GithubCardTray({
  lang,
  renderCopyAction,
  onCopySuccess,
  onCopyError,
}: GithubCardTrayProps) {
  const { copyText } = useClipboardCopy()

  const copyActionProps: GlassCopyActionProps = {
    idleLabel: t(UI_COPY.copy, lang),
    pendingLabel: t(UI_COPY.copying, lang),
    successLabel: t(UI_COPY.copied, lang),
    errorLabel: t(UI_COPY.copyFailed, lang),
    resetAfter: 2200,
    size: 'sm',
    tint: 0.28,
    className: 'about-copy-btn',
    onCopy: async () => {
      await copyText(GITHUB_URL)
      onCopySuccess?.(GITHUB_URL)
    },
    ...(onCopyError ? { onCopyError } : {}),
  }

  return (
    <div
      className="about-bento"
      data-reveal=""
      style={{ '--stagger': 2 } as CSSProperties}
    >
      <p className="slabel">
        <span className="slabel-dot" aria-hidden="true" />
        {t(ABOUT_COPY.linksHeading, lang)}
      </p>

      <a
        className="ccard primary-ccard"
        href={GITHUB_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span className="cc-icon" aria-hidden="true">
          <GitHubIcon className="size-5" />
        </span>
        <span className="cc-arrow" aria-hidden="true">
          ↗
        </span>
        <span className="cc-body">
          <strong>{t(UI_COPY.githubCta, lang)}</strong>
          <span>{GITHUB_HANDLE}</span>
        </span>
      </a>

      {/* Recessed action tray framing the Copy button */}
      <div className="about-action-bar">
        <span className="about-action-url">{GITHUB_DISPLAY_URL}</span>
        {renderCopyAction ? (
          renderCopyAction(copyActionProps)
        ) : (
          <DefaultCopyAction {...copyActionProps} />
        )}
      </div>

      <div className="cgrid">
        <div className="ccard static-ccard">
          <span className="cc-body">
            <strong>{t(ABOUT_COPY.trilingualLabel, lang)}</strong>
            <span>{t(ABOUT_COPY.trilingualValue, lang)}</span>
          </span>
        </div>

        <div className="ccard static-ccard">
          <span className="cc-body">
            <strong>{t(ABOUT_COPY.locationLabel, lang)}</strong>
            <span>{t(ABOUT_COPY.locationValue, lang)}</span>
          </span>
        </div>

        <div className="ccard static-ccard col-span-2">
          <span className="cc-body">
            <strong>{t(ABOUT_COPY.availabilityLabel, lang)}</strong>
            <span>{t(ABOUT_COPY.availabilityValue, lang)}</span>
          </span>
        </div>
      </div>
    </div>
  )
}
