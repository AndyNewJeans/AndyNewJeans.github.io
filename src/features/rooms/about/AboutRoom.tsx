import type { CSSProperties, ReactNode } from 'react'
import type { GlassCopyActionProps } from '@/adapters/liquid-glass/types'
import {
  UI_COPY,
  t,
  type AboutContent,
  type CopyTargetKind,
  type Lang,
} from '@/domain'
import { GithubCardTray } from './GithubCardTray'
import { HongKongClockWell } from './HongKongClockWell'

export interface AboutRoomProps {
  readonly active: boolean
  readonly lang: Lang
  readonly content: AboutContent
  readonly headingRef?: (el: HTMLHeadingElement | null) => void
  readonly renderCopyAction?: (props: GlassCopyActionProps) => ReactNode
  readonly onCopySuccess?: (value: string, kind?: CopyTargetKind) => void
  readonly onCopyError?: (error: unknown, kind?: CopyTargetKind) => void
}

export function AboutRoom({
  active,
  lang,
  content,
  headingRef,
  renderCopyAction,
  onCopySuccess,
  onCopyError,
}: AboutRoomProps) {
  return (
    <div className="about-spread">
      <HongKongClockWell active={active} lang={lang} />

      <div
        className="about-bio"
        data-reveal=""
        style={{ '--stagger': 1 } as CSSProperties}
      >
        <div>
          <p className="eyebrow">{t(content.eyebrow, lang)}</p>
          <h1
            ref={headingRef}
            id={active ? 'room-heading' : undefined}
            className="display-title"
            tabIndex={active ? -1 : undefined}
          >
            {t(content.headline, lang)}
          </h1>
          <p className="about-role">{t(content.role, lang)}</p>
        </div>

        <div className="about-prose">
          {content.bio.map((line) => (
            <p key={line.en} className="bio-p">
              {t(line, lang)}
            </p>
          ))}
          <p className="quiet-note">{t(UI_COPY.privacyNote, lang)}</p>
        </div>
      </div>

      <GithubCardTray
        lang={lang}
        {...(renderCopyAction ? { renderCopyAction } : {})}
        {...(onCopySuccess ? { onCopySuccess } : {})}
        {...(onCopyError ? { onCopyError } : {})}
      />
    </div>
  )
}
