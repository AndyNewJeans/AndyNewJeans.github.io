import { useEffect, useRef } from 'react'
import type { ToyRendererProps } from './types'

const SCALE_TICKS = [-64, -48, -32, -16, 0, 16, 32, 48, 64] as const
const REDUCED_ANGLE = 18
const DOCKED_ANGLE = 14

export function AnalogGaugeToy({
  id,
  docked,
  reducedMotion,
  getMotion,
  scheduler,
}: ToyRendererProps) {
  const needleRef = useRef<SVGLineElement | null>(null)
  const hoverBoostRef = useRef(0)
  const simRef = useRef({ angle: 16, vel: 0 })

  useEffect(() => {
    const s = simRef.current
    if (docked || reducedMotion) {
      const restAngle = reducedMotion ? REDUCED_ANGLE : DOCKED_ANGLE
      s.angle = restAngle
      s.vel = 0
      hoverBoostRef.current = 0
      needleRef.current?.setAttribute('transform', `rotate(${restAngle.toFixed(2)} 70 82)`)
      return
    }

    return scheduler.register({
      id: `toy:${id}:gauge`,
      phase: 'toys',
      tick(ctx) {
        if (ctx.reducedMotion) {
          s.angle = REDUCED_ANGLE
          s.vel = 0
          hoverBoostRef.current = 0
          needleRef.current?.setAttribute(
            'transform',
            `rotate(${REDUCED_ANGLE.toFixed(2)} 70 82)`,
          )
          return false
        }

        const mot = getMotion(id)
        const speed = Math.hypot(mot.vx, mot.vy)
        const idleWave =
          Math.sin(ctx.elapsed * 1.45) * 14 + Math.cos(ctx.elapsed * 2.9) * 5 + 10
        const kick = Math.min(44, speed * 0.09) + hoverBoostRef.current * 34
        const target = Math.max(-56, Math.min(62, idleWave + kick))

        s.vel += ((target - s.angle) * 32 - s.vel * 4.8) * ctx.dt
        s.angle += s.vel * ctx.dt
        hoverBoostRef.current *= Math.exp(-3.4 * ctx.dt)

        needleRef.current?.setAttribute('transform', `rotate(${s.angle.toFixed(2)} 70 82)`)
        return true
      },
    })
  }, [id, docked, reducedMotion, getMotion, scheduler])

  return (
    <div
      className={`toy-surface toy-analog-gauge ${docked ? 'is-docked' : ''}`}
      onPointerEnter={() => {
        if (!docked && !reducedMotion) {
          hoverBoostRef.current = 1
          scheduler.wake()
        }
      }}
      onPointerMove={() => {
        if (!docked && !reducedMotion) {
          hoverBoostRef.current = Math.min(1, hoverBoostRef.current + 0.16)
          scheduler.wake()
        }
      }}
    >
      {!docked && (
        <>
          <span className="gauge-screw tl" aria-hidden="true" />
          <span className="gauge-screw tr" aria-hidden="true" />
          <span className="gauge-screw bl" aria-hidden="true" />
          <span className="gauge-screw br" aria-hidden="true" />
        </>
      )}

      <svg viewBox="0 0 140 112" className="toy-svg" aria-hidden="true">
        <rect x="11" y="11" width="118" height="90" rx="18" className="gauge-face" />

        <path
          d="M 28 74 A 46 46 0 0 1 70 36"
          fill="none"
          className="gauge-arc-jade"
          strokeWidth={docked ? '5.5' : '4.5'}
          strokeLinecap="round"
        />
        <path
          d="M 74 36 A 46 46 0 0 1 100 50"
          fill="none"
          className="gauge-arc-brass"
          strokeWidth={docked ? '5.5' : '4.5'}
          strokeLinecap="round"
        />
        <path
          d="M 103 54 A 46 46 0 0 1 112 74"
          fill="none"
          className="gauge-arc-red"
          strokeWidth={docked ? '5.5' : '4.5'}
          strokeLinecap="round"
        />

        {!docked &&
          SCALE_TICKS.map((deg) => (
            <line
              key={deg}
              x1="70"
              y1="26"
              x2="70"
              y2={deg % 32 === 0 ? '33' : '30.5'}
              transform={`rotate(${deg} 70 82)`}
              className={deg % 32 === 0 ? 'gauge-tick major' : 'gauge-tick'}
            />
          ))}

        {!docked && (
          <text x="70" y="64" textAnchor="middle" className="gauge-unit">
            p95 · ms
          </text>
        )}

        <line
          ref={needleRef}
          x1="70"
          y1="82"
          x2="70"
          y2="30"
          transform="rotate(16 70 82)"
          className="gauge-needle"
        />

        <circle cx="70" cy="82" r="8.5" className="gauge-hub" />
        <circle cx="70" cy="82" r="3.2" className="gauge-hub-core" />
      </svg>
    </div>
  )
}
