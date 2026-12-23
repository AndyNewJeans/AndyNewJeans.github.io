import { useEffect, useRef, useState } from 'react'
import type { RoomId } from '@/content/portfolio'
import type { ResolvedTheme } from '@/lib/theme'

export interface ToyMotionRef {
  vx: number
  vy: number
  dragging: boolean
}

export interface TerrariumToyProps {
  id: RoomId
  toyIndex: number
  theme: ResolvedTheme
  docked: boolean
  reducedMotion: boolean
  motionStoreRef: React.MutableRefObject<ToyMotionRef[]>
}

interface HkClockAngles {
  hourAngle: number
  minuteAngle: number
  secondAngle: number
}

function getHkClockAngles(): HkClockAngles {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '12')
  const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  const ss = Number(parts.find((p) => p.type === 'second')?.value ?? '0')
  return {
    hourAngle: ((hh % 12) + mm / 60) * 30,
    minuteAngle: (mm + ss / 60) * 6,
    secondAngle: ss * 6,
  }
}

/* ==========================================================================
   1. ABOUT — Suction-Mounted Braun Mini Clock (HK UTC+8)
   ========================================================================== */
function BraunClockToy({
  docked,
  reducedMotion,
}: Omit<TerrariumToyProps, 'id' | 'toyIndex' | 'theme' | 'motionStoreRef'>) {
  const [angles, setAngles] = useState<HkClockAngles>(() => getHkClockAngles())

  useEffect(() => {
    const update = () => setAngles(getHkClockAngles())
    update()
    const timer = window.setInterval(update, reducedMotion ? 15_000 : 1000)
    return () => window.clearInterval(timer)
  }, [reducedMotion])

  return (
    <div className={`toy-surface toy-braun-clock ${docked ? 'is-docked' : ''}`}>
      <svg viewBox="0 0 120 120" className="toy-svg" aria-hidden="true">
        {/* Matte recessed Braun watch face */}
        <circle cx="60" cy="60" r="52" className="bc-dial-face" />
        <circle cx="60" cy="60" r="49" className="bc-dial-rim" />

        {/* Minute & hour batons */}
        {Array.from({ length: docked ? 12 : 60 }, (_, idx) => {
          const deg = docked ? idx * 30 : idx * 6
          const isQuarter = deg % 90 === 0
          const isHour = deg % 30 === 0
          if (docked && !isQuarter && !isHour) return null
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

        {/* Hour hand */}
        <line
          x1="60"
          y1="65"
          x2="60"
          y2="34"
          transform={`rotate(${angles.hourAngle} 60 60)`}
          className="bc-hand-hr"
        />

        {/* Minute hand */}
        <line
          x1="60"
          y1="66"
          x2="60"
          y2="23"
          transform={`rotate(${angles.minuteAngle} 60 60)`}
          className="bc-hand-min"
        />

        {/* Iconic Braun sweeping terracotta-orange second hand */}
        <line
          x1="60"
          y1="72"
          x2="60"
          y2="19"
          transform={`rotate(${angles.secondAngle} 60 60)`}
          className="bc-hand-sec"
        />

        {/* Center cap */}
        <circle cx="60" cy="60" r="3.8" className="bc-pin" />
        <circle cx="60" cy="60" r="1.4" className="bc-pin-dot" />
      </svg>
    </div>
  )
}

/* ==========================================================================
   2. TECH STACK — Clear Acrylic 4-Key Mechanical Switch Tester
   ========================================================================== */
const KEYCAPS = [
  { id: 'ts', label: 'TS', tone: 'ivory' },
  { id: 'ui', label: 'UI', tone: 'sage' },
  { id: 'api', label: 'API', tone: 'slate' },
  { id: 'ai', label: 'AI', tone: 'terracotta' },
] as const

function KeycapTesterToy({
  docked,
}: Omit<TerrariumToyProps, 'id' | 'toyIndex' | 'theme' | 'reducedMotion' | 'motionStoreRef'>) {
  const [pressedIdx, setPressedIdx] = useState<number | null>(null)

  return (
    <div
      className={`toy-surface toy-switch-tester ${docked ? 'is-docked' : ''}`}
      onPointerLeave={() => setPressedIdx(null)}
    >
      {/* 4 miniature brass corner hex standoffs in the clear acrylic housing */}
      {!docked && (
        <>
          <span className="acrylic-screw tl" aria-hidden="true" />
          <span className="acrylic-screw tr" aria-hidden="true" />
          <span className="acrylic-screw bl" aria-hidden="true" />
          <span className="acrylic-screw br" aria-hidden="true" />
        </>
      )}

      <div className="keycap-grid">
        {KEYCAPS.map((cap, idx) => (
          <span
            key={cap.id}
            className={`pbt-keycap tone-${cap.tone} ${pressedIdx === idx ? 'is-pressed' : ''}`}
            onPointerEnter={() => {
              if (!docked) setPressedIdx(idx)
            }}
            onPointerLeave={() => {
              setPressedIdx((prev) => (prev === idx ? null : prev))
            }}
            aria-hidden="true"
          >
            <span className="pbt-cap-top">{!docked && cap.label}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/* ==========================================================================
   3. AI & RAG — Jeweler's 10x Optical Loupe (Magnifying Lens)
   ========================================================================== */
function JewelerLoupeToy({
  docked,
}: Omit<TerrariumToyProps, 'id' | 'toyIndex' | 'theme' | 'reducedMotion' | 'motionStoreRef'>) {
  return (
    <div className={`toy-surface toy-jeweler-loupe ${docked ? 'is-docked' : ''}`}>
      <svg viewBox="0 0 120 120" className="toy-svg" aria-hidden="true">
        {/* Crisp outer anodized optical bezel ring + machined silver inner chamfer */}
        <circle cx="60" cy="60" r="56.5" className="loupe-collar" />
        <circle cx="60" cy="60" r="47.5" className="loupe-chamfer" />

        {/* Ultra-delicate optical reticle etched on the crystal lens — leaves center clear to magnify foliage! */}
        {!docked && (
          <>
            <circle cx="60" cy="60" r="39" className="loupe-scale-ring" />
            <line x1="60" y1="53" x2="60" y2="67" className="loupe-cross" />
            <line x1="53" y1="60" x2="67" y2="60" className="loupe-cross" />
            <circle cx="60" cy="60" r="3.2" className="loupe-center-pip" />
            <text x="60" y="96.5" textAnchor="middle" className="loupe-spec">
              10× · RAG
            </text>
          </>
        )}

        {/* Curved optical crown glass glint */}
        <path
          d="M 28 38 A 40 40 0 0 1 68 21"
          fill="none"
          stroke="rgba(255, 255, 255, 0.72)"
          strokeWidth={docked ? '3.5' : '2.6'}
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}

/* ==========================================================================
   4. ORDER FLOW — Thick Magnetic Glass Paperweight Block (Optical Depth Parallax!)
   ========================================================================== */
function PaperTicketToy({
  toyIndex,
  docked,
  reducedMotion,
  motionStoreRef,
}: Omit<TerrariumToyProps, 'id' | 'theme'>) {
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const parallaxRef = useRef({ x: 0, y: 0, vx: 0, vy: 0 })

  useEffect(() => {
    if (docked || reducedMotion) {
      if (sheetRef.current) sheetRef.current.style.transform = ''
      return
    }
    let rafId = 0
    let last = performance.now()

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick)
      const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000))
      last = now
      const mot = motionStoreRef.current[toyIndex] ?? { vx: 0, vy: 0, dragging: false }
      const p = parallaxRef.current
      // Subtle internal refraction shift as if the ivory slip is encased inside thick crystal
      const targetX = Math.max(-4.2, Math.min(4.2, -mot.vx * 0.0085))
      const targetY = Math.max(-4.2, Math.min(4.2, -mot.vy * 0.0085))
      p.vx += ((targetX - p.x) * 56 - p.vx * 9.5) * dt
      p.vy += ((targetY - p.y) * 56 - p.vy * 9.5) * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (
        sheetRef.current &&
        (Math.abs(p.x) > 0.02 || Math.abs(p.y) > 0.02 || Math.abs(p.vx) > 0.02 || Math.abs(p.vy) > 0.02)
      ) {
        sheetRef.current.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0)`
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [toyIndex, docked, reducedMotion, motionStoreRef])

  return (
    <div className={`toy-surface toy-paper-ticket ${docked ? 'is-docked' : ''}`}>
      {/* 4 brushed-brass corner magnetic studs embedded in the clear glass block */}
      {!docked && (
        <>
          <span className="ticket-magnet tl" aria-hidden="true" />
          <span className="ticket-magnet tr" aria-hidden="true" />
          <span className="ticket-magnet bl" aria-hidden="true" />
          <span className="ticket-magnet br" aria-hidden="true" />
        </>
      )}

      {/* Encased ivory order slip floating behind polished optical glass */}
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

      {/* Top crystal specular glaze passing right over the suspended slip */}
      <span className="ticket-glass-glaze" aria-hidden="true" />
    </div>
  )
}

/* ==========================================================================
   5. ANALYTICS — Machined Analog Dial Gauge (Live Oscillating Brass Needle)
   ========================================================================== */
function AnalogGaugeToy({
  toyIndex,
  docked,
  reducedMotion,
  motionStoreRef,
}: Omit<TerrariumToyProps, 'id' | 'theme'>) {
  const needleRef = useRef<SVGLineElement | null>(null)
  const hoverBoostRef = useRef(0)
  const simRef = useRef({ angle: 16, vel: 0 })

  useEffect(() => {
    let rafId = 0
    let last = performance.now()
    let elapsed = 0

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick)
      const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000))
      last = now
      elapsed += dt

      const mot = motionStoreRef.current[toyIndex] ?? { vx: 0, vy: 0, dragging: false }
      const speed = Math.hypot(mot.vx, mot.vy)
      const s = simRef.current

      if (reducedMotion) {
        s.angle = 18
      } else {
        const idleWave = docked
          ? 14
          : Math.sin(elapsed * 1.45) * 14 + Math.cos(elapsed * 2.9) * 5 + 10
        const kick = Math.min(44, speed * 0.09) + hoverBoostRef.current * 34
        const target = Math.max(-56, Math.min(62, idleWave + kick))
        s.vel += ((target - s.angle) * 32 - s.vel * 4.8) * dt
        s.angle += s.vel * dt
        hoverBoostRef.current *= Math.exp(-3.4 * dt)
      }

      if (needleRef.current) {
        needleRef.current.setAttribute('transform', `rotate(${s.angle.toFixed(2)} 70 82)`)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [toyIndex, docked, reducedMotion, motionStoreRef])

  return (
    <div
      className={`toy-surface toy-analog-gauge ${docked ? 'is-docked' : ''}`}
      onPointerEnter={() => {
        if (!docked) hoverBoostRef.current = 1
      }}
      onPointerMove={() => {
        if (!docked) hoverBoostRef.current = Math.min(1, hoverBoostRef.current + 0.16)
      }}
    >
      {/* 4 miniature machined corner screws */}
      {!docked && (
        <>
          <span className="gauge-screw tl" aria-hidden="true" />
          <span className="gauge-screw tr" aria-hidden="true" />
          <span className="gauge-screw bl" aria-hidden="true" />
          <span className="gauge-screw br" aria-hidden="true" />
        </>
      )}

      <svg viewBox="0 0 140 112" className="toy-svg" aria-hidden="true">
        {/* Recessed meter face */}
        <rect x="11" y="11" width="118" height="90" rx="18" className="gauge-face" />

        {/* Precision arc bands: jade -> warm brass -> terracotta redline */}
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

        {/* Graduated scale ticks */}
        {!docked &&
          [-64, -48, -32, -16, 0, 16, 32, 48, 64].map((deg) => (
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

        {/* Live oscillating physical brass/terracotta needle */}
        <line
          ref={needleRef}
          x1="70"
          y1="82"
          x2="70"
          y2="30"
          transform="rotate(16 70 82)"
          className="gauge-needle"
        />

        {/* Machined brass pivot hub */}
        <circle cx="70" cy="82" r="8.5" className="gauge-hub" />
        <circle cx="70" cy="82" r="3.2" className="gauge-hub-core" />
      </svg>
    </div>
  )
}

export function TerrariumToy(props: TerrariumToyProps) {
  switch (props.id) {
    case 'about':
      return <BraunClockToy docked={props.docked} reducedMotion={props.reducedMotion} />
    case 'stack':
      return <KeycapTesterToy docked={props.docked} />
    case 'ai-rag':
      return <JewelerLoupeToy docked={props.docked} />
    case 'order-flow':
      return (
        <PaperTicketToy
          toyIndex={props.toyIndex}
          docked={props.docked}
          reducedMotion={props.reducedMotion}
          motionStoreRef={props.motionStoreRef}
        />
      )
    case 'analytics':
      return (
        <AnalogGaugeToy
          toyIndex={props.toyIndex}
          docked={props.docked}
          reducedMotion={props.reducedMotion}
          motionStoreRef={props.motionStoreRef}
        />
      )
  }
}
