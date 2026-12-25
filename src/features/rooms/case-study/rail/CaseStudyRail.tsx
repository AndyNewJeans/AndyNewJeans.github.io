import { useId } from 'react'
import { CASE_COPY, t } from '@/domain'
import { RoomIcon } from '@/features/icons'
import { useCaseStudyRail, type CaseStudyRailProps } from './useCaseStudyRail'

export function CaseStudyRail(props: CaseStudyRailProps) {
  const { projectId, lang, sections } = props
  const { activeSection, geometry, railRef, fillLineRef, runnerRef, jumpToSection } =
    useCaseStudyRail(props)
  const uid = useId()

  return (
    <nav
      ref={railRef}
      className="case-rail"
      aria-label={t(CASE_COPY.railAria, lang)}
    >
      <div
        className="rail-track-wrap"
        style={{ height: `${geometry.height}px` }}
        aria-hidden="true"
      >
        <svg
          className="rail-thread"
          viewBox={`0 0 28 ${geometry.height}`}
          style={{ height: `${geometry.height}px` }}
          fill="none"
        >
          <defs>
            <linearGradient
              id={`${uid}-rail-grad`}
              x1="14"
              y1={geometry.startY}
              x2="14"
              y2={geometry.endY}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--ink-muted)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--project-accent)" />
            </linearGradient>
          </defs>
          <line
            x1="14"
            y1={geometry.startY}
            x2="14"
            y2={geometry.endY}
            className="rail-track"
          />
          <line
            ref={fillLineRef}
            x1="14"
            y1={geometry.startY}
            x2="14"
            stroke={`url(#${uid}-rail-grad)`}
            className="rail-fill"
          />
        </svg>
        <span
          ref={runnerRef}
          className="rail-runner"
        >
          <RoomIcon id={projectId} className="rail-icon" />
        </span>
      </div>

      {sections.map((sec, index) => {
        const isOn = activeSection === sec.id
        return (
          <button
            key={sec.id}
            type="button"
            className={`rail-jump ${isOn ? 'on' : ''}`}
            aria-current={isOn ? 'location' : undefined}
            onClick={() => jumpToSection(index)}
          >
            <span className="rail-stop-dot" aria-hidden="true" />
            <span className="rail-stop-label">{t(sec.label, lang)}</span>
          </button>
        )
      })}
    </nav>
  )
}
