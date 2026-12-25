import { useEffect, useRef, useState } from 'react'
import { CASE_COPY, t, type Lang, type ProjectRoomDef } from '@/domain'
import { RoomHeading } from '../../RoomHeading'
import { CaseColophon } from '../CaseColophon'
import { TourViewer, type TourSelection } from './TourViewer'
import type { ProductTour, StoryProps } from './types'
import './tour.css'
import './story.css'

interface ProjectProps {
  readonly project: ProjectRoomDef
  readonly tour: ProductTour
  readonly active: boolean
  readonly lang: Lang
}

function Film({ tour, active, lang, screenButton }: Pick<ProjectProps, 'tour' | 'active'> & StoryProps) {
  const [paused, setPaused] = useState(false)
  const [inView, setInView] = useState(true)
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!active || !frame.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setInView(!!entry?.isIntersecting))
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [active])

  const { Cover } = tour
  const pause = lang === 'zh' ? '暂停动画' : 'Pause animation'
  const play = lang === 'zh' ? '播放动画' : 'Play animation'
  return (
    <div className="story-film" ref={frame} data-running={active && !paused && inView}>
      <div className="film-screen">
        <Cover lang={lang} />
        <button className="film-open" {...screenButton('overview')}
          aria-label={lang === 'zh' ? '产品导览' : 'Product tour'}
        />
        <button className="film-control" type="button" aria-label={paused ? play : pause}
          onClick={() => setPaused(value => !value)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
            <path d={paused ? 'M6 3L21 12 6 21Z' : 'M5 4h5v16H5zM14 4h5v16h-5z'} />
          </svg>
        </button>
      </div>
    </div>
  )
}

export function ProductStory({ project, tour, active, lang }: ProjectProps) {
  const { screens, icon, Story, intro } = tour
  const name = t(project.label, lang)
  const [selected, setSelected] = useState<TourSelection | null>(null)
  if (!active && selected !== null) setSelected(null)
  const { content } = project
  const screenButton: StoryProps['screenButton'] = (id, view = 'fit') => ({
    type: 'button',
    'aria-haspopup': 'dialog',
    onClick(event) {
      const index = screens.findIndex(screen => screen.id === id)
      if (index >= 0) setSelected({ index, zoomed: view === 'detail', trigger: event.currentTarget })
    },
  })

  return (
    <>
      <div className="case-head product-head" data-sec="overview">
        <div className="case-title-lockup" data-reveal="">
          <img className="tour-icon" width="96" height="96" src={icon} alt="" />
          <div className="case-name">
            <RoomHeading active={active} className="case-wordmark" lang="en">{name}</RoomHeading>
            <p className="case-sub">{t(content.tagline, lang)}</p>
          </div>
        </div>
        <Film tour={tour} active={active && selected === null} lang={lang} screenButton={screenButton} />
        <CaseColophon role={content.role} stack={content.stack} platform={intro.platform} lang={lang} />
        <div className="case-ps story-brief" data-rise="">
          <section className="studio-card">
            <h2 className="card-k">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10" cy="10" r="7.2"/><path d="m16 16 5 5M10 6.5V11M10 13.5v.1"/>
              </svg>
              {t(CASE_COPY.problemHeading, lang)}
            </h2>
            <p className="card-big">{t(intro.problem, lang)}</p>
          </section>
          <section className="studio-card">
            <h2 className="card-k">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 17c0-2-4-3.6-4-8a7 7 0 0 1 14 0c0 4.4-4 6-4 8ZM9 20h6M11 22h2M9.4 9.4 12 12l3-3M12 12v5"/>
              </svg>
              {t(CASE_COPY.solutionHeading, lang)}
            </h2>
            <p className="card-big">{t(intro.solution, lang)}</p>
          </section>
        </div>
        <p className="story-prose story-context" data-rise="">{t(content.thesis, lang)}</p>
      </div>

      <Story lang={lang} screenButton={screenButton} />

      {selected !== null && (
        <TourViewer name={name} screens={screens} selection={selected}
          lang={lang} onDismiss={() => setSelected(null)} />
      )}
    </>
  )
}
