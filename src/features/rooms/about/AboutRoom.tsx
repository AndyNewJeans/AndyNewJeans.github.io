import type { CSSProperties } from 'react'
import {
  UI_COPY,
  t,
  type AboutContent,
  type Lang,
} from '@/domain'
import { ContactTray } from './ContactTray'
import { HongKongClockWell } from './HongKongClockWell'
import { RoomHeading } from '../RoomHeading'

export interface AboutRoomProps {
  readonly active: boolean
  readonly lang: Lang
  readonly content: AboutContent
}

export function AboutRoom({
  active,
  lang,
  content,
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
          <RoomHeading active={active} className="display-title">
            {t(content.headline, lang)}
          </RoomHeading>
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

      <ContactTray lang={lang} />
    </div>
  )
}
