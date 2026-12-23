import { Fragment, type CSSProperties, type ReactNode } from 'react'
import type { GlassCopyActionProps } from '@/adapters/liquid-glass/types'
import {
  ABOUT_COPY,
  COPY_TARGET_LIST,
  UI_COPY,
  t,
  type CopyTargetDef,
  type CopyTargetKind,
  type Lang,
} from '@/domain'
import { GitHubIcon, MailIcon } from '@/features/specimens'
import { copyText, useCopyAction } from '@/platform'

export interface GithubCardTrayProps {
  readonly lang: Lang
  readonly renderCopyAction?: (props: GlassCopyActionProps) => ReactNode
  readonly onCopySuccess?: (value: string, kind?: CopyTargetKind) => void
  readonly onCopyError?: (error: unknown, kind?: CopyTargetKind) => void
}

function TargetIcon({ kind }: { readonly kind: CopyTargetKind }) {
  switch (kind) {
    case 'github':
      return <GitHubIcon className="size-5" />
    case 'email':
      return <MailIcon className="size-5" />
  }
}

function DefaultCopyAction({
  idleLabel,
  pendingLabel,
  successLabel,
  errorLabel,
  onCopy,
  onCopySuccess,
  onCopyError,
  resetAfter = 2200,
  className,
}: GlassCopyActionProps) {
  const { status, label, announcement, isBusy, isLocked, trigger } = useCopyAction({
    idleLabel,
    pendingLabel,
    successLabel,
    errorLabel,
    onCopy,
    onCopySuccess,
    onCopyError,
    resetAfter,
  })

  return (
    <span className="about-copy-fallback-wrap">
      <button
        type="button"
        className={`about-copy-fallback ${className ?? ''}`.trim()}
        data-state={status}
        aria-busy={isBusy}
        aria-disabled={isLocked || undefined}
        onClick={trigger}
      >
        {label}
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
  const buildCopyActionProps = (target: CopyTargetDef): GlassCopyActionProps => ({
    idleLabel: t(UI_COPY.copy, lang),
    pendingLabel: t(UI_COPY.copying, lang),
    successLabel: t(UI_COPY.copied, lang),
    errorLabel: t(UI_COPY.copyFailed, lang),
    resetAfter: 2200,
    size: 'sm',
    className: 'about-copy-btn',
    onCopy: () => copyText(target.value),
    ...(onCopySuccess
      ? {
          onCopySuccess: () => {
            onCopySuccess(target.value, target.kind)
          },
        }
      : {}),
    ...(onCopyError
      ? {
          onCopyError: (error: unknown) => {
            onCopyError(error, target.kind)
          },
        }
      : {}),
  })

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

      {COPY_TARGET_LIST.map((target) => {
        const copyProps = buildCopyActionProps(target)
        return (
          <Fragment key={target.kind}>
            <a
              className="ccard primary-ccard"
              href={target.href}
              {...(target.external
                ? { target: '_blank', rel: 'noopener noreferrer' }
                : {})}
            >
              <span className="cc-icon" aria-hidden="true">
                <TargetIcon kind={target.kind} />
              </span>
              <span className="cc-arrow" aria-hidden="true">
                ↗
              </span>
              <span className="cc-body">
                <strong>{t(target.ctaLabel, lang)}</strong>
                <span>{t(target.subLabel, lang)}</span>
              </span>
            </a>

            {/* Recessed action tray framing the Copy button */}
            <div className="about-action-bar" data-copy-target={target.kind}>
              <span className="about-action-url">{target.displayValue}</span>
              {renderCopyAction ? (
                renderCopyAction(copyProps)
              ) : (
                <DefaultCopyAction {...copyProps} />
              )}
            </div>
          </Fragment>
        )
      })}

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
