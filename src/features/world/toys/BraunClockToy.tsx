import { useHongKongTime } from '@/platform'
import type { ToyRendererProps } from './types'

const DOCKED_DEGREES = Array.from({ length: 12 }, (_, idx) => idx * 30)
const FULL_DEGREES = Array.from({ length: 60 }, (_, idx) => idx * 6)

export function BraunClockToy({ docked, reducedMotion }: ToyRendererProps) {
  const time = useHongKongTime(!docked && !reducedMotion)
  const ticks = docked ? DOCKED_DEGREES : FULL_DEGREES

  return (
    <div className={`toy-surface toy-braun-clock ${docked ? 'is-docked' : ''}`}>
      <svg viewBox="0 0 120 120" className="toy-svg" aria-hidden="true">
        <circle cx="60" cy="60" r="52" className="bc-dial-face" />
        <circle cx="60" cy="60" r="49" className="bc-dial-rim" />

        {ticks.map((deg) => {
          const isQuarter = deg % 90 === 0
          const isHour = deg % 30 === 0
          return (
            <line
              key={deg}
              x1="60"
              y1={isQuarter ? '13.5' : isHour ? '14.5' : '15.5'}
              x2="60"
              y2={isQuarter ? '22.5' : isHour ? '20.5' : '18'}
              transform={`rotate(${deg} 60 60)`}
              className={
                isQuarter ? 'bc-tick quarter' : isHour ? 'bc-tick hour' : 'bc-tick min'
              }
            />
          )
        })}

        {!docked && (
          <>
            <text x="60" y="34.5" textAnchor="middle" className="bc-brand">
              HKG
            </text>
            <text x="60" y="92" textAnchor="middle" className="bc-sub">
              UTC+8
            </text>
          </>
        )}

        <line
          x1="60"
          y1="65"
          x2="60"
          y2="34"
          transform={`rotate(${time.hourAngle} 60 60)`}
          className="bc-hand-hr"
        />

        <line
          x1="60"
          y1="66"
          x2="60"
          y2="23"
          transform={`rotate(${time.minuteAngle} 60 60)`}
          className="bc-hand-min"
        />

        <line
          x1="60"
          y1="72"
          x2="60"
          y2="19"
          transform={`rotate(${time.secondAngle} 60 60)`}
          className="bc-hand-sec"
        />

        <circle cx="60" cy="60" r="3.8" className="bc-pin" />
        <circle cx="60" cy="60" r="1.4" className="bc-pin-dot" />
      </svg>
    </div>
  )
}
