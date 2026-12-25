import type { CSSProperties } from 'react'
import { CASE_COPY, t, type BilingualText, type Lang } from '@/domain'

export interface CaseColophonProps {
  readonly role: BilingualText
  readonly platform?: BilingualText
  readonly stack: readonly string[]
  readonly lang: Lang
}

export function CaseColophon({ role, stack, lang, platform }: CaseColophonProps) {
  return (
    <dl
      className="case-meta"
      data-reveal=""
      style={{ '--stagger': 1 } as CSSProperties}
    >
      <div>
        <dt>
          <span className="meta-dt-icon" aria-hidden="true">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="8" cy="5.5" r="2.6" />
              <path d="M3.2 13.2a4.8 4.8 0 0 1 9.6 0" />
            </svg>
          </span>
          {t(CASE_COPY.roleLabel, lang)}
        </dt>
        <dd>{t(role, lang)}</dd>
      </div>

      {platform && (
        <div>
          <dt>
            <span className="meta-dt-icon" aria-hidden="true">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round">
                <rect x="1" y="2" width="14" height="9.5" rx="1.5" />
                <path d="M8 12v2m-3 0h6"/>
              </svg>
            </span>
            {lang === 'zh' ? '平台' : 'Platform'}
          </dt>
          <dd>{t(platform, lang)}</dd>
        </div>
      )}

      <div>
        <dt>
          <span className="meta-dt-icon" aria-hidden="true">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 2.5 2.5 5.5 8 8.5l5.5-3L8 2.5Z" />
              <path d="M2.5 8.5 8 11.5l5.5-3" />
              <path d="M2.5 11.2 8 14l5.5-2.8" />
            </svg>
          </span>
          {t(CASE_COPY.stackLabel, lang)}
        </dt>
        <dd className="meta-tags">
          {stack.map((tech) => (
            <span key={tech} className="meta-stack-item">
              {tech}
            </span>
          ))}
        </dd>
      </div>
    </dl>
  )
}
