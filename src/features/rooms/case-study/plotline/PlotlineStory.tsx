import { useState } from 'react'
import { t, type Lang, type ProjectRoomDef } from '@/domain'
import { CaseColophon } from '../CaseColophon'
import { TourViewer } from './TourViewer'
import icon from './images/icon.svg'
import { screens } from './tour'
import './plotline.css'

interface PlotlineProps {
  readonly project: ProjectRoomDef<'plotline'>
  readonly active: boolean
  readonly lang: Lang
  readonly headingRef: ((el: HTMLHeadingElement | null) => void) | undefined
}

function ForecastCover({ lang, onOpen }: { lang: Lang; onOpen: () => void }) {
  const zh = lang === 'zh'
  const forecast = screens[0]
  return (
    <div className="plot-cover">
      <svg className="plot-waves" viewBox="0 0 900 520" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <path d="M-40 469C104 401 166 551 309 467S487 341 612 421 770 449 944 321" />
        <path d="M-40 493C104 425 166 575 309 491S487 365 612 445 770 473 944 345" />
        <circle cx="309" cy="467" r="4" />
      </svg>
      <div className="plot-pitch">
        <svg viewBox="12 13 78 68" fill="none" strokeWidth="6" strokeLinecap="round" aria-hidden="true">
          <path d="M16 63h9c7 0 8-25 15-25s8 37 15 37 8-25 15-25h10" stroke="#2684ff" />
          <path d="M16 46h9c7 0 8-25 15-25s8 37 15 37 8-25 15-25h10" stroke="#5eead4" />
          <circle cx="79" cy="33" r="7" fill="white" stroke="#0d1b2a" strokeWidth="3" />
        </svg>
        <p>
          {zh ? '明天要用' : 'How much power'}{' '}
          <span>{zh ? '多少电？' : 'tomorrow?'}</span>
        </p>
        <button type="button" aria-haspopup="dialog" onClick={onOpen}>
          {zh ? '浏览产品' : 'Product tour'}
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 16 16 4M5 4h11v11" />
          </svg>
        </button>
      </div>
      <div className="plot-laptop">
        <img src={forecast.src} width={forecast.width} height={forecast.height} alt={t(forecast.alt, lang)} />
      </div>
    </div>
  )
}

export function PlotlineStory({ project, active, lang, headingRef }: PlotlineProps) {
  const [selected, setSelected] = useState<number | null>(null)
  if (!active && selected !== null) setSelected(null)
  const { content } = project

  return (
    <>
      <div className="case-head" data-sec={screens[0].id}>
        <div className="case-title-lockup" data-reveal="">
          <img className="plot-icon" width="96" height="96" src={icon} alt="" />
          <div className="case-name">
            <h1
              ref={headingRef}
              id={active ? 'room-heading' : undefined}
              className="case-wordmark"
              tabIndex={active ? -1 : undefined}
              lang="en"
            >
              {t(project.label, lang)}
            </h1>
            <p className="case-sub">{t(content.tagline, lang)}</p>
          </div>
        </div>
        <ForecastCover lang={lang} onOpen={() => setSelected(0)} />
      </div>

      {screens.slice(1).map((screen, index) => (
        <section key={screen.id} data-sec={screen.id} className="plot-chapter" data-rise="">
          <h2>{t(screen.title, lang)}</h2>
          <p>{t(screen.description, lang)}</p>
          <button
            type="button"
            className="plot-shot"
            aria-haspopup="dialog"
            aria-label={(lang === 'zh' ? '放大查看' : 'Enlarge ') + t(screen.label, lang)}
            onClick={() => setSelected(index + 1)}
          >
            <img
              loading="lazy"
              decoding="async"
              width={screen.width}
              height={screen.height}
              src={screen.src}
              alt={t(screen.alt, lang)}
            />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7" />
            </svg>
          </button>
        </section>
      ))}

      <section className="plot-chapter" data-rise="">
        <h2>{lang === 'zh' ? '一套流程，两个视图' : 'One workflow, two views'}</h2>
        <p>{t(content.thesis, lang)}</p>
        <CaseColophon role={content.role} stack={content.stack} lang={lang} />
      </section>

      {selected !== null && (
        <TourViewer initialIndex={selected} lang={lang} onDismiss={() => setSelected(null)} />
      )}
    </>
  )
}
