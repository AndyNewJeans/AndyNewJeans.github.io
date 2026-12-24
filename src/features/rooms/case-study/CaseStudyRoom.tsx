import { lazy, Suspense, useState, type CSSProperties, type RefObject } from 'react'
import {
  CASE_COPY,
  CASE_SECTIONS,
  getNextRoomId,
  t,
  type Lang,
  type ProjectRoomDef,
  type RoomId,
} from '@/domain'
import { Specimen } from '@/features/specimens'
import { useCaseStudyRail } from '../hooks/useCaseStudyRail'
import { useScrollReveal } from '../hooks/useScrollReveal'
import { CaseColophon } from './CaseColophon'
import { CaseNextPlate } from './CaseNextPlate'
import { CaseStudyRail } from './CaseStudyRail'
import { PlotlineStory } from './plotline/PlotlineStory'
import { screens } from './plotline/tour'

const ProjectShowcase = lazy(() => import('./ProjectShowcase'))

export interface CaseStudyRoomProps {
  readonly project: ProjectRoomDef
  readonly active: boolean
  readonly settled: boolean
  readonly lang: Lang
  readonly scrollerRef: RefObject<HTMLDivElement | null>
  readonly headingRef?: (el: HTMLHeadingElement | null) => void
  readonly onSelectRoom: (room: RoomId) => void
}

export function CaseStudyRoom({
  project,
  active,
  settled,
  lang,
  scrollerRef,
  headingRef,
  onSelectRoom,
}: CaseStudyRoomProps) {
  useScrollReveal(scrollerRef, { active, settled, enabled: true })

  const sections = project.id === 'plotline' ? screens : CASE_SECTIONS
  const rail = useCaseStudyRail({
    scrollerRef,
    sections,
    active,
    lang,
    roomId: project.id,
  })

  const nextRoomId = getNextRoomId(project.id)

  return (
    <div
      className={`case-layout side-${project.side}`}
      style={{ '--project-accent': project.accentHex } as CSSProperties}
    >
      <CaseStudyRail
        projectId={project.id}
        lang={lang}
        sections={sections}
        activeSection={rail.activeSection}
        geometry={rail.geometry}
        railRef={rail.railRef}
        fillLineRef={rail.fillLineRef}
        runnerRef={rail.runnerRef}
        setButtonRef={rail.setButtonRef}
        onJumpToSection={rail.jumpToSection}
      />

      <article className="case-story">
        {project.id === 'plotline' ? (
          <PlotlineStory project={project} active={active} lang={lang} headingRef={headingRef} />
        ) : (
          <DemoStory project={project} active={active} lang={lang} headingRef={headingRef} />
        )}

        <CaseNextPlate nextRoomId={nextRoomId} lang={lang} onSelectRoom={onSelectRoom} />
      </article>
    </div>
  )
}

function DemoStory({ project, active, lang, headingRef }: {
  readonly project: ProjectRoomDef<'agents' | 'operations'>
  readonly active: boolean
  readonly lang: Lang
  readonly headingRef: CaseStudyRoomProps['headingRef']
}) {
  // Keep the preview in place during the outgoing slide and on return visits.
  const [opened, setOpened] = useState(active)
  if (active && !opened) setOpened(true)

  const { content } = project
  return (
    <>
      <div className="case-head" data-sec="overview">
        <div className="project-frame">
          {opened && (
            <Suspense fallback={<Specimen id={project.id} className="demo-loading" />}>
              <ProjectShowcase project={project.id} lang={lang} />
            </Suspense>
          )}
        </div>
        <div
          className="case-title-lockup"
          data-reveal=""
          style={{ '--stagger': 0 } as CSSProperties}
        >
          <span className="case-icon-badge" aria-hidden="true">
            <Specimen id={project.id} className="project-icon" />
          </span>
          <div className="case-name">
            <h1
              ref={headingRef}
              id={active ? 'room-heading' : undefined}
              className="case-wordmark"
              tabIndex={active ? -1 : undefined}
            >
              <span>{t(content.titleLead, lang)}</span>{' '}
              <em className="case-wordmark-accent">{t(content.titleAccent, lang)}</em>
            </h1>
            <p className="case-sub">{t(content.tagline, lang)}</p>
          </div>
        </div>

        <CaseColophon role={content.role} stack={content.stack} lang={lang} />
      </div>

      {/* Display-scale Problem & Solution sculptural ceramic cards */}
      <div
        className="case-ps"
        data-sec="problem"
        data-reveal=""
        style={{ '--stagger': 2 } as CSSProperties}
      >
        <section className="studio-card prob">
          <h2 className="card-k">
            <span className="k-dot d-terracotta" aria-hidden="true" />
            {t(CASE_COPY.problemHeading, lang)}
          </h2>
          <p className="card-big">{t(content.problem, lang)}</p>
        </section>

        <section className="studio-card sol">
          <h2 className="card-k">
            <span className="k-dot d-jade" aria-hidden="true" />
            {t(CASE_COPY.solutionHeading, lang)}
          </h2>
          <p className="card-big">{t(content.solution, lang)}</p>
        </section>
      </div>

      <p className="case-thesis" data-rise="">
        {t(content.thesis, lang)}
      </p>

      {/* Sculptural What I built & How it holds up cards with quiet display counters */}
      <div className="case-ps case-end" data-sec="details" data-rise="">
        <section className="studio-card case-detail-card">
          <h2 className="card-k">
            <span className="k-dot d-project" aria-hidden="true" />
            {t(CASE_COPY.builtHeading, lang)}
          </h2>
          <ol className="case-ol built-ol" role="list">
            {content.built.map((item, idx) => (
              <li key={item.lead.en} style={{ '--li-idx': idx } as CSSProperties}>
                <strong>{t(item.lead, lang)}</strong>
                <span>{t(item.rest, lang)}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="studio-card case-detail-card">
          <h2 className="card-k">
            <span className="k-dot d-brass" aria-hidden="true" />
            {t(CASE_COPY.craftHeading, lang)}
          </h2>
          <ol className="case-ol craft-ol" role="list">
            {content.craft.map((item, idx) => (
              <li key={item.lead.en} style={{ '--li-idx': idx } as CSSProperties}>
                <strong>{t(item.lead, lang)}</strong>
                <span>{t(item.rest, lang)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  )
}
