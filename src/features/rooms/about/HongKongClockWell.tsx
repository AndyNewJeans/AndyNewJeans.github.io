import type { CSSProperties } from 'react'
import { ABOUT_COPY, t, type Lang } from '@/domain'
import { Specimen } from '@/features/specimens'
import { useHongKongTime } from '@/platform'

export interface HongKongClockWellProps {
  readonly active: boolean
  readonly lang: Lang
}

const DIAL_TICKS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] as const

export function HongKongClockWell({ active, lang }: HongKongClockWellProps) {
  const hk = useHongKongTime(active)

  return (
    <aside
      className="about-well"
      data-reveal=""
      style={{ '--stagger': 0 } as CSSProperties}
      aria-label={t(ABOUT_COPY.clockAria, lang)}
    >
      <div className="about-well-inner">
        <div className="clock-dial-wrap" aria-hidden="true">
          <svg className="clock-dial-svg" viewBox="0 0 180 180">
            <circle cx="90" cy="90" r="80" className="dial-bezel-ring" />
            <circle cx="90" cy="90" r="73" className="dial-face" />
            <circle cx="90" cy="90" r="52" className="dial-ring faint" />
            {DIAL_TICKS.map((deg) => (
              <line
                key={deg}
                x1="90"
                y1={deg % 90 === 0 ? '20' : '24'}
                x2="90"
                y2={deg % 90 === 0 ? '31' : '29'}
                transform={`rotate(${deg} 90 90)`}
                className={deg % 90 === 0 ? 'dial-tick major' : 'dial-tick'}
              />
            ))}
            <text x="90" y="45" textAnchor="middle" className="dial-num">
              12
            </text>
            <text x="139" y="93.5" textAnchor="middle" className="dial-num">
              3
            </text>
            <text x="90" y="143" textAnchor="middle" className="dial-num">
              6
            </text>
            <text x="41" y="93.5" textAnchor="middle" className="dial-num">
              9
            </text>
            <line
              x1="90"
              y1="96"
              x2="90"
              y2="34"
              transform={`rotate(${hk.minuteAngle} 90 90)`}
              className="dial-hand-min"
            />
            <line
              x1="90"
              y1="96"
              x2="90"
              y2="50"
              transform={`rotate(${hk.hourAngle} 90 90)`}
              className="dial-hand-hr"
            />
            <g
              className="dial-sec-group"
              style={{ transform: `rotate(${hk.secondAngle}deg)` }}
            >
              <line x1="90" y1="104" x2="90" y2="29" className="dial-hand" />
            </g>
            <circle cx="90" cy="90" r="4.4" className="dial-center" />
          </svg>
        </div>

        <div className="well-clock-readout">
          <span className="well-time">{hk.time}</span>
          <span className="well-period">{t(ABOUT_COPY.clockPeriod, lang)}</span>
        </div>
      </div>
      <Specimen id="about" className="harbour-gecko" />
    </aside>
  )
}
