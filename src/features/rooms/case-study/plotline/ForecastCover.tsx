import { t } from '@/domain'
import type { CoverProps } from '../tour/types'
import { TourButton } from '../tour/TourButton'
import './plotline.css'

export function ForecastCover({ lang, screens, onOpen }: CoverProps) {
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
        <TourButton lang={lang} onOpen={onOpen} />
      </div>
      <div className="plot-laptop">
        <img src={forecast.src} width={forecast.width} height={forecast.height} alt={t(forecast.alt, lang)} />
      </div>
    </div>
  )
}
