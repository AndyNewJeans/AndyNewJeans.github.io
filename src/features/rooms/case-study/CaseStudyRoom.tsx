import { lazy, Suspense, type CSSProperties, type RefObject } from 'react'
import {
  CASE_COPY,
  CASE_SECTIONS,
  getNextRoomId,
  t,
  type Lang,
  type ProjectRoomDef,
  type ProjectHighlight,
  type RoomId,
} from '@/domain'
import { RoomIcon } from '@/features/icons'
import { useScrollReveal } from './useScrollReveal'
import { CaseColophon } from './CaseColophon'
import { CaseNextPlate } from './CaseNextPlate'
import { CaseStudyRail } from './rail/CaseStudyRail'
import { ProductStory } from './tour/ProductStory'
import { daybook } from './operations/tour'
import { plotline } from './plotline/tour'
import { RoomHeading } from '../RoomHeading'

const AgentDemo = lazy(() => import('./AgentDemo'))
const tours = { operations: daybook, plotline }

export interface CaseStudyRoomProps {
  readonly project: ProjectRoomDef
  readonly active: boolean
  readonly settled: boolean
  readonly lang: Lang
  readonly scrollerRef: RefObject<HTMLDivElement | null>
  readonly onSelectRoom: (room: RoomId) => void
}

export function CaseStudyRoom({
  project,
  active,
  settled,
  lang,
  scrollerRef,
  onSelectRoom,
}: CaseStudyRoomProps) {
  useScrollReveal(scrollerRef, { active, settled })

  const sections = project.id === 'agents' ? CASE_SECTIONS : tours[project.id].chapters
  const nextRoomId = getNextRoomId(project.id)

  return (
    <div
      className={`case-layout side-${project.side}${project.id === 'agents' ? '' : ' product-case'}`}
      style={{ '--project-accent': project.accentHex } as CSSProperties}
    >
      <CaseStudyRail
        projectId={project.id}
        lang={lang}
        sections={sections}
        active={active}
        scrollerRef={scrollerRef}
      />

      <article className="case-story">
        {project.id === 'agents' ? (
          <DemoStory project={project} active={active} lang={lang} />
        ) : (
          <ProductStory project={project} tour={tours[project.id]} active={active} lang={lang} />
        )}

        <CaseNextPlate nextRoomId={nextRoomId} lang={lang} onSelectRoom={onSelectRoom} />
      </article>
    </div>
  )
}

function DemoStory({ project, active, lang }: {
  readonly project: ProjectRoomDef<'agents'>
  readonly active: boolean
  readonly lang: Lang
}) {
  const { content } = project
  return (
    <>
      <div className="case-head" data-sec="overview">
        <div className="project-frame">
          <Suspense fallback={<RoomIcon id={project.id} className="demo-loading" />}>
            <AgentDemo lang={lang} />
          </Suspense>
        </div>
        <div
          className="case-title-lockup"
          data-reveal=""
          style={{ '--stagger': 0 } as CSSProperties}
        >
          <span className="case-icon-badge" aria-hidden="true">
            <RoomIcon id={project.id} className="project-icon" />
          </span>
          <div className="case-name">
            <RoomHeading active={active} className="case-wordmark">
              <span>{t(content.titleLead, lang)}</span>{' '}
              <em className="case-wordmark-accent">{t(content.titleAccent, lang)}</em>
            </RoomHeading>
            <p className="case-sub">{t(content.tagline, lang)}</p>
          </div>
        </div>

        <CaseColophon role={content.role} stack={content.stack} lang={lang} />
      </div>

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

      <div className="case-ps case-end" data-sec="details" data-rise="">
        <ProjectDetails kind="built" items={content.built} lang={lang} />
        <ProjectDetails kind="craft" items={content.craft} lang={lang} />
      </div>
    </>
  )
}

function ProjectDetails({ kind, items, lang }: {
  readonly kind: 'built' | 'craft'
  readonly items: readonly ProjectHighlight[]
  readonly lang: Lang
}) {
  const built = kind === 'built'
  return (
    <section className="studio-card case-detail-card">
      <h2 className="card-k">
        <span className={built ? 'k-dot d-project' : 'k-dot d-brass'} aria-hidden="true" />
        {t(built ? CASE_COPY.builtHeading : CASE_COPY.craftHeading, lang)}
      </h2>
      <ol className={built ? 'case-ol built-ol' : 'case-ol craft-ol'} role="list">
        {items.map((item, idx) => (
          <li key={item.lead.en} style={{ '--li-idx': idx } as CSSProperties}>
            <strong>{t(item.lead, lang)}</strong>
            <span>{t(item.rest, lang)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
