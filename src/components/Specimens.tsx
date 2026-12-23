import { useId } from 'react'
import type { RoomId } from '@/content/portfolio'

export function Specimen({
  id,
  className = 'size-14',
}: {
  id: RoomId
  className?: string
}) {
  const uid = useId()

  switch (id) {
    case 'about':
      // Suction-Mounted Braun Mini Clock (matches floating BraunClockToy in Day & Night)
      return (
        <svg viewBox="0 0 64 64" fill="none" className={`specimen-svg spec-about ${className}`} aria-hidden="true">
          <circle cx="32" cy="32" r="26" className="sp-clock-body" />
          <circle cx="32" cy="32" r="21.5" className="sp-clock-face" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
            const major = deg % 90 === 0
            return (
              <line
                key={deg}
                x1="32"
                y1={major ? '13.2' : '14.5'}
                x2="32"
                y2={major ? '18.2' : '17.2'}
                transform={`rotate(${deg} 32 32)`}
                className={major ? 'sp-clock-tick major' : 'sp-clock-tick'}
              />
            )
          })}
          {/* Hour & minute hands */}
          <path d="M32 34L41.5 39.5" className="sp-clock-hand hr" />
          <path d="M32 34L45 27.5" className="sp-clock-hand min" />
          {/* Iconic Braun sweeping terracotta second hand */}
          <path d="M34.5 36.5L23.5 18.5" className="sp-clock-sec" />
          <circle cx="32" cy="32" r="3" className="sp-clock-pin" />
          <circle cx="32" cy="32" r="1.1" fill="#FFF7F4" />
        </svg>
      )

    case 'stack':
      // Clear Acrylic 4-Key Mechanical Switch Tester (matches floating KeycapTesterToy)
      return (
        <svg viewBox="0 0 64 64" fill="none" className={`specimen-svg spec-stack ${className}`} aria-hidden="true">
          {/* Clear chamfered acrylic base plate */}
          <rect x="6" y="10" width="52" height="44" rx="11" className="sp-acrylic-plate" />
          {/* 4 miniature brass corner screws */}
          <circle cx="11" cy="15" r="1.65" fill="#D4B062" />
          <circle cx="53" cy="15" r="1.65" fill="#D4B062" />
          <circle cx="11" cy="49" r="1.65" fill="#D4B062" />
          <circle cx="53" cy="49" r="1.65" fill="#D4B062" />

          {/* Top-left Ivory PBT keycap */}
          <rect x="13" y="15.5" width="17" height="15" rx="4.2" fill="#C9C3B6" />
          <rect x="14.5" y="16.5" width="14" height="11.2" rx="3" fill="#FCFBF8" />

          {/* Top-right Sage PBT keycap */}
          <rect x="34" y="15.5" width="17" height="15" rx="4.2" fill="#2D5749" />
          <rect x="35.5" y="16.5" width="14" height="11.2" rx="3" fill="#5B9582" />

          {/* Bottom-left Slate PBT keycap */}
          <rect x="13" y="33.5" width="17" height="15" rx="4.2" fill="#273D4E" />
          <rect x="14.5" y="34.5" width="14" height="11.2" rx="3" fill="#4E6F88" />

          {/* Bottom-right Terracotta PBT keycap */}
          <rect x="34" y="33.5" width="17" height="15" rx="4.2" fill="#8C2F1B" />
          <rect x="35.5" y="34.5" width="14" height="11.2" rx="3" fill="#D45F43" />
        </svg>
      )

    case 'ai-rag':
      // Jeweler's 10x Optical Loupe (matches floating JewelerLoupeToy)
      return (
        <svg viewBox="0 0 64 64" fill="none" className={`specimen-svg spec-ai ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-loupe-metal`} x1="8" y1="8" x2="54" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#464E59" />
              <stop offset="100%" stopColor="#1B2027" />
            </linearGradient>
          </defs>
          {/* Protruding machined anodized swing-out handle lug + brass pivot rivet */}
          <g transform="rotate(36 46 46)">
            <rect
              x="40"
              y="39.5"
              width="21"
              height="13"
              rx="6.5"
              fill={`url(#${uid}-loupe-metal)`}
              stroke="#E2E8F0"
              strokeOpacity="0.32"
              strokeWidth="1.2"
            />
            <circle cx="53.5" cy="46" r="2.7" fill="#E3C47E" stroke="#7A5B22" strokeWidth="0.9" />
          </g>
          {/* Anodized outer ring + silver inner chamfer + clear crystal lens */}
          <circle
            cx="29"
            cy="29"
            r="22"
            fill={`url(#${uid}-loupe-metal)`}
            stroke="#E2E8F0"
            strokeOpacity="0.32"
            strokeWidth="1.2"
          />
          <circle cx="29" cy="29" r="16.5" className="sp-loupe-lens" />
          {/* Delicate optical reticle + curved glass glint */}
          <line x1="29" y1="24.5" x2="29" y2="33.5" className="sp-loupe-cross" />
          <line x1="24.5" y1="29" x2="33.5" y2="29" className="sp-loupe-cross" />
          <circle cx="29" cy="29" r="2.2" className="sp-loupe-pip" />
          <path d="M18.5 22.5A13 13 0 0 1 32 16" className="sp-loupe-glint" />
        </svg>
      )

    case 'order-flow':
      // Thick Magnetic Glass Block / Lucite Ticket Frame (matches floating Glass Ticket Block)
      return (
        <svg viewBox="0 0 64 64" fill="none" className={`specimen-svg spec-order ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-glass-glaze`} x1="10" y1="6" x2="52" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
              <stop offset="34%" stopColor="#FFFFFF" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* Thick chamfered clear acrylic / optical glass paperweight block */}
          <rect x="8" y="6" width="48" height="52" rx="11" className="sp-acrylic-plate" />
          {/* 4 machined brushed-brass corner magnetic studs */}
          <circle cx="13" cy="11" r="1.75" fill="#D4B062" />
          <circle cx="51" cy="11" r="1.75" fill="#D4B062" />
          <circle cx="13" cy="53" r="1.75" fill="#D4B062" />
          <circle cx="51" cy="53" r="1.75" fill="#D4B062" />

          {/* Encased warm ivory order slip floating inside the clear glass border */}
          <rect
            x="16.5"
            y="13.5"
            width="31"
            height="37"
            rx="3.6"
            fill="#FBF8EF"
            stroke="#24211D"
            strokeOpacity="0.28"
            strokeWidth="1.25"
          />

          {/* Header bar + status dot + dotted divider */}
          <line x1="20.5" y1="20.5" x2="33" y2="20.5" stroke="#24211D" strokeOpacity="0.52" strokeWidth="2" strokeLinecap="round" />
          <circle cx="42.5" cy="20.5" r="2.1" fill="#2D6A58" />
          <line x1="20" y1="25" x2="44" y2="25" stroke="#24211D" strokeOpacity="0.24" strokeWidth="1.15" strokeDasharray="2 2.2" />

          {/* Checkmarked structured order lines */}
          <path d="M20.5 31l1.5 1.5 2.8-2.8" stroke="#2D6A58" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="28" y1="31" x2="43" y2="31" stroke="#24211D" strokeOpacity="0.34" strokeWidth="2.1" strokeLinecap="round" />

          <path d="M20.5 37.5l1.5 1.5 2.8-2.8" stroke="#2D6A58" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="28" y1="37.5" x2="39.5" y2="37.5" stroke="#24211D" strokeOpacity="0.34" strokeWidth="2.1" strokeLinecap="round" />

          {/* Tilted sage SYNCED stamp */}
          <rect
            x="30"
            y="42"
            width="13.5"
            height="4.8"
            rx="1.4"
            transform="rotate(-4 36.5 44.4)"
            fill="#2D6A58"
            fillOpacity="0.18"
            stroke="#2D6A58"
            strokeWidth="1.1"
          />

          {/* Diagonal optical glass glaze sweeping over the encased slip */}
          <rect x="8.8" y="6.8" width="46.4" height="50.4" rx="10.2" fill={`url(#${uid}-glass-glaze)`} />
          <path d="M13 13.5L26 9.5" stroke="#FFFFFF" strokeOpacity="0.72" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )

    case 'analytics':
      // Machined Analog Dial Gauge (matches floating AnalogGaugeToy in Day & Night)
      return (
        <svg viewBox="0 0 64 64" fill="none" className={`specimen-svg spec-analytics ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-gauge-body`} x1="8" y1="10" x2="56" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#C8CFD8" />
              <stop offset="55%" stopColor="#858E99" />
              <stop offset="100%" stopColor="#4F5762" />
            </linearGradient>
          </defs>
          {/* Brushed metallic instrument bezel + 4 corner screws */}
          <rect
            x="6"
            y="10"
            width="52"
            height="44"
            rx="12"
            fill={`url(#${uid}-gauge-body)`}
            className="sp-gauge-bezel"
          />
          <circle cx="11.2" cy="15.2" r="1.5" fill="#ECEFF3" fillOpacity="0.82" />
          <circle cx="52.8" cy="15.2" r="1.5" fill="#ECEFF3" fillOpacity="0.82" />
          <circle cx="11.2" cy="48.8" r="1.5" fill="#ECEFF3" fillOpacity="0.82" />
          <circle cx="52.8" cy="48.8" r="1.5" fill="#ECEFF3" fillOpacity="0.82" />

          {/* Recessed dial face (adapts to Day porcelain / Night slate-graphite like AnalogGaugeToy) */}
          <rect x="11.5" y="15.5" width="41" height="33" rx="7.5" className="sp-gauge-face" />

          {/* Jade -> Brass -> Terracotta arc */}
          <path d="M18 39A14.5 14.5 0 0 1 32 24.5" className="sp-gauge-arc-jade" />
          <path d="M34 24.7A14.5 14.5 0 0 1 42.5 29.8" className="sp-gauge-arc-brass" />
          <path d="M44 31.8A14.5 14.5 0 0 1 46 39" className="sp-gauge-arc-red" />

          {/* Oscillating terracotta needle + brass hub */}
          <line x1="32" y1="41" x2="40" y2="26.5" className="sp-gauge-needle" />
          <circle cx="32" cy="41" r="4.2" fill="#2E333B" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="1" />
          <circle cx="32" cy="41" r="1.7" fill="#E2C27A" />
        </svg>
      )
  }
}

export function GitHubIcon({ className = 'size-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.36 1.12 2.94.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z" />
    </svg>
  )
}
