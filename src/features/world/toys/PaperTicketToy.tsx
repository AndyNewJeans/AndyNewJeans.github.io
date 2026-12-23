import { useEffect, useRef } from 'react'
import type { ToyRendererProps } from './types'

const PARALLAX_LIMIT = 4.2
const PARALLAX_VELOCITY_SCALE = 0.0085
const PARALLAX_STIFFNESS = 56
const PARALLAX_DAMPING = 9.5
const PARALLAX_EPS = 0.02

export function PaperTicketToy({
  id,
  docked,
  reducedMotion,
  getMotion,
  scheduler,
}: ToyRendererProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const parallaxRef = useRef({ x: 0, y: 0, vx: 0, vy: 0 })

  useEffect(() => {
    const p = parallaxRef.current
    if (docked || reducedMotion) {
      p.x = 0
      p.y = 0
      p.vx = 0
      p.vy = 0
      if (sheetRef.current) {
        sheetRef.current.style.transform = ''
      }
      return
    }

    return scheduler.register({
      id: `toy:${id}:parallax`,
      phase: 'toys',
      tick(ctx) {
        if (ctx.reducedMotion) {
          p.x = 0
          p.y = 0
          p.vx = 0
          p.vy = 0
          if (sheetRef.current) sheetRef.current.style.transform = ''
          return false
        }

        const mot = getMotion(id)
        const targetX = Math.max(
          -PARALLAX_LIMIT,
          Math.min(PARALLAX_LIMIT, -mot.vx * PARALLAX_VELOCITY_SCALE),
        )
        const targetY = Math.max(
          -PARALLAX_LIMIT,
          Math.min(PARALLAX_LIMIT, -mot.vy * PARALLAX_VELOCITY_SCALE),
        )

        p.vx += ((targetX - p.x) * PARALLAX_STIFFNESS - p.vx * PARALLAX_DAMPING) * ctx.dt
        p.vy += ((targetY - p.y) * PARALLAX_STIFFNESS - p.vy * PARALLAX_DAMPING) * ctx.dt
        p.x += p.vx * ctx.dt
        p.y += p.vy * ctx.dt

        const settled =
          !mot.dragging &&
          Math.abs(targetX) < 0.01 &&
          Math.abs(targetY) < 0.01 &&
          Math.abs(p.x) < PARALLAX_EPS &&
          Math.abs(p.y) < PARALLAX_EPS &&
          Math.abs(p.vx) < PARALLAX_EPS &&
          Math.abs(p.vy) < PARALLAX_EPS

        if (settled) {
          p.x = 0
          p.y = 0
          p.vx = 0
          p.vy = 0
          if (sheetRef.current && sheetRef.current.style.transform !== '') {
            sheetRef.current.style.transform = ''
          }
          return false
        }

        if (sheetRef.current) {
          sheetRef.current.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0)`
        }
        return true
      },
    })
  }, [id, docked, reducedMotion, getMotion, scheduler])

  return (
    <div className={`toy-surface toy-paper-ticket ${docked ? 'is-docked' : ''}`}>
      {!docked && (
        <>
          <span className="ticket-magnet tl" aria-hidden="true" />
          <span className="ticket-magnet tr" aria-hidden="true" />
          <span className="ticket-magnet bl" aria-hidden="true" />
          <span className="ticket-magnet br" aria-hidden="true" />
        </>
      )}

      <div ref={sheetRef} className="paper-slip-sheet">
        <div className="paper-slip-head">
          <span>ORDER #042</span>
          <i className="paper-dot" />
        </div>
        <div className="paper-slip-rule" />
        <div className="paper-slip-rows">
          <div className="paper-row">
            <span className="pr-check">✓</span>
            <i className="pr-line w-a" />
            <b>12×</b>
          </div>
          <div className="paper-row">
            <span className="pr-check">✓</span>
            <i className="pr-line w-b" />
            <b>06×</b>
          </div>
          {!docked && (
            <div className="paper-row">
              <span className="pr-check">✓</span>
              <i className="pr-line w-c" />
              <b>04×</b>
            </div>
          )}
        </div>
        {!docked && <span className="paper-stamp">SYNCED</span>}
      </div>

      <span className="ticket-glass-glaze" aria-hidden="true" />
    </div>
  )
}
