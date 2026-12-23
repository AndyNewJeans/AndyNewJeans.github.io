import type { CSSProperties } from 'react'
import { CASE_COPY, t, type BilingualText, type Lang } from '@/domain'

export interface CaseColophonProps {
  readonly role: BilingualText
  readonly stack: readonly string[]
  readonly lang: Lang
}

export function CaseColophon({ role, stack, lang }: CaseColophonProps) {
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

      <div className="meta-stack-col">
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
              <rect x="3.5" y="7" width="9" height="6.5" rx="1.8" />
              <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
            </svg>
          </span>
          {t(CASE_COPY.codeLabel, lang)}
        </dt>
        <dd>{t(CASE_COPY.codeValue, lang)}</dd>
      </div>
    </dl>
  )
}
