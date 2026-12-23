import { useId, type RefObject } from 'react'
import {
  CASE_COPY,
  t,
  type CaseSectionId,
  type CaseSectionSpec,
  type Lang,
  type ProjectRoomId,
} from '@/domain'
import { Specimen } from '@/features/specimens'
import type { RailGeometry } from '../hooks/useCaseStudyRail'

export interface CaseStudyRailProps {
  readonly projectId: ProjectRoomId
  readonly lang: Lang
  readonly sections: readonly CaseSectionSpec[]
  readonly activeSection: CaseSectionId
  readonly geometry: RailGeometry
  readonly railRef: RefObject<HTMLElement | null>
  readonly fillLineRef: RefObject<SVGLineElement | null>
  readonly runnerRef: RefObject<HTMLSpanElement | null>
  readonly setButtonRef: (id: CaseSectionId) => (el: HTMLButtonElement | null) => void
  readonly onJumpToSection: (id: CaseSectionId) => void
}

export function CaseStudyRail({
  projectId,
  lang,
  sections,
  activeSection,
  geometry,
  railRef,
  fillLineRef,
  runnerRef,
  setButtonRef,
  onJumpToSection,
}: CaseStudyRailProps) {
  const uid = useId()

  return (
    <nav
      ref={railRef}
      className="case-rail"
      aria-label={t(CASE_COPY.railAria, lang)}
    >
      {/* Continuous DOM-measured SVG vertical progress thread + sliding Specimen icon runner */}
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
            y2={geometry.startY}
            stroke={`url(#${uid}-rail-grad)`}
            className="rail-fill"
          />
        </svg>
        <span
          ref={runnerRef}
          className="rail-runner"
          style={{ transform: `translate3d(0, ${geometry.startY}px, 0)` }}
        >
          <Specimen id={projectId} className="rail-specimen" />
        </span>
      </div>

      {sections.map((sec) => {
        const isOn = activeSection === sec.id
        return (
          <button
            key={sec.id}
            ref={setButtonRef(sec.id)}
            type="button"
            className={`rail-jump ${isOn ? 'on' : ''}`}
            aria-current={isOn ? 'location' : undefined}
            onClick={() => onJumpToSection(sec.id)}
          >
            <span className="rail-stop-dot" aria-hidden="true" />
            <span className="rail-stop-label">{t(sec.label, lang)}</span>
          </button>
        )
      })}
    </nav>
  )
}
