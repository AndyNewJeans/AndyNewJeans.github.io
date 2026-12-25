import type { CSSProperties, RefObject } from 'react'
import { getNextRoomId, type Lang, type ProjectRoomDef, type RoomId } from '@/domain'
import { CaseNextPlate } from './CaseNextPlate'
import { CaseStudyRail } from './rail/CaseStudyRail'
import { ProductStory } from './tour/ProductStory'
import { tours } from './tours'
import { useScrollReveal } from './useScrollReveal'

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
  const tour = tours[project.id]

  return (
    <div
      className={`case-layout side-${project.side}`}
      style={{ '--project-accent': project.accentHex } as CSSProperties}
    >
      <CaseStudyRail
        projectId={project.id}
        lang={lang}
        sections={tour.chapters}
        active={active}
        scrollerRef={scrollerRef}
      />
      <article className="case-story">
        <ProductStory project={project} tour={tour} active={active} lang={lang} />
        <CaseNextPlate nextRoomId={getNextRoomId(project.id)} lang={lang} onSelectRoom={onSelectRoom} />
      </article>
    </div>
  )
}
