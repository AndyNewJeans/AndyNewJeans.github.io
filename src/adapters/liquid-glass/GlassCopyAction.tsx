import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { GlassLayer } from '@/components/liquid-glass/glass-layer'
import type { GlassCopyActionProps } from './types'

export type GlassCopyActionStatus = 'idle' | 'pending' | 'success' | 'error'

const SIZES = {
  sm: {
    host: 'h-8 pl-4 text-[13px]',
    drop: 'size-8 [&_svg]:size-3.5',
    apart: 52,
    merged: 30,
    cap: 32,
  },
  md: {
    host: 'h-10 pl-5 text-sm',
    drop: 'size-10 [&_svg]:size-4',
    apart: 65,
    merged: 36,
    cap: 40,
  },
  lg: {
    host: 'h-12 pl-6 text-[15px]',
    drop: 'size-12 [&_svg]:size-[18px]',
    apart: 78,
    merged: 42,
    cap: 48,
  },
} as const

const MERGED_SHIFT = 3
const CLEAR_FALLBACK_CLASS =
  'border border-black/10 bg-white/60 text-neutral-900 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900'

const LETTER = { duration: 0.25, gap: 0.01 }
const RISE = 0.25
const CHECK = 0.54
const SUCCESS_WAIT = 0.6

const LETTERS_CSS = `
@keyframes glass-letter{from{opacity:0;filter:blur(10px) brightness(0)}}
[data-glass-letter]{animation:glass-letter var(--glass-letter-time,.4s) var(--glass-letter-ease,ease-out) both;animation-delay:calc(var(--glass-c,0) * .01s)}
@keyframes glass-fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){[data-glass-letter]{animation:glass-fade .15s ease-out both}}
`

const fade = (to: string) =>
  `linear-gradient(${to},transparent,#000 8px,#000 calc(100% - 8px),transparent)`

const LABEL_MASK: CSSProperties = {
  maskImage: `${fade('to right')},${fade('to bottom')}`,
  maskComposite: 'intersect',
  WebkitMaskImage: `${fade('to right')},${fade('to bottom')}`,
  WebkitMaskComposite: 'source-in',
}

const BEND: CSSProperties = { scale: 'var(--glass-bend, 1)' }
const EASE_CLASS =
  'duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none'

const SVG_BASE = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

function ArrowIcon() {
  return (
    <svg {...SVG_BASE} strokeWidth="2">
      <path d="M4 12h14" />
      <path d="m11 5 7 7-7 7" />
    </svg>
  )
}

function SpinnerIcon() {
  return (
    <svg {...SVG_BASE} strokeWidth="2.5" data-glass-spin="">
      <path d="M21 12a9 9 0 1 1-6.22-8.56" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg {...SVG_BASE} strokeWidth="2.5">
      <path data-glass-draw="" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  )
}

/**
 * Gooey-droplet Liquid Glass copy action built directly on <GlassLayer />,
 * avoiding vendored glass-action-button.tsx's static glass-sweep/glass-wave import (~66 KB min).
 */
export function GlassCopyAction({
  idleLabel,
  pendingLabel,
  successLabel,
  errorLabel,
  onCopy,
  onCopyError,
  resetAfter = 2200,
  size = 'sm',
  tint = 0.28,
  className = '',
}: GlassCopyActionProps) {
  const s = SIZES[size]
  const [status, setStatus] = useState<GlassCopyActionStatus>('idle')
  const [touched, setTouched] = useState(false)
  const [labelWidth, setLabelWidth] = useState<number>()
  const [landed, setLanded] = useState(0)

  const sizerRef = useRef<HTMLSpanElement>(null)
  const aliveRef = useRef(true)
  const runIdRef = useRef(0)

  const label =
    status === 'pending'
      ? pendingLabel
      : status === 'success'
        ? successLabel
        : status === 'error'
          ? (errorLabel ?? idleLabel)
          : idleLabel

  useEffect(() => {
    const el = sizerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setLabelWidth(el.offsetWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    if ((status !== 'success' && status !== 'error') || resetAfter <= 0) return
    const timer = window.setTimeout(() => {
      setStatus('idle')
    }, resetAfter)
    return () => window.clearTimeout(timer)
  }, [status, resetAfter])

  const handleClick = () => {
    if (status === 'pending' || status === 'success') return
    const id = ++runIdRef.current
    const isCurrent = () => aliveRef.current && id === runIdRef.current

    setTouched(true)
    setStatus('pending')

    // Invoke synchronously inside the click gesture so clipboard APIs keep user activation
    const work = new Promise<void>((resolve) => {
      resolve(onCopy())
    })

    work.then(
      () => {
        if (!isCurrent()) return
        setStatus('success')
        setLanded((n) => n + 1)
      },
      (error: unknown) => {
        if (isCurrent()) {
          setStatus('error')
        }
        onCopyError?.(error)
      },
    )
  }

  const apart = status === 'idle' || status === 'error'
  const swap = touched ? { 'data-glass-in': '' } : {}
  const spelled = typeof label === 'string'
  const entrance = !touched
    ? 0
    : spelled
      ? LETTER.duration + LETTER.gap * Math.max(0, Array.from(label).length - 1)
      : RISE
  const swollen = Math.max(entrance, touched ? CHECK : 0) + SUCCESS_WAIT

  const liveAnnouncement =
    status === 'pending'
      ? pendingLabel
      : status === 'success'
        ? successLabel
        : status === 'error'
          ? (errorLabel ?? '')
          : ''

  return (
    <button
      type="button"
      data-glass-host=""
      data-glass-tempo="quick"
      data-state={status}
      aria-busy={status === 'pending'}
      aria-disabled={status === 'pending' || status === 'success' || undefined}
      onClick={handleClick}
      style={{ paddingRight: s.merged }}
      className={`inline-flex shrink-0 cursor-pointer items-center rounded-full font-semibold whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:cursor-default ${s.host} ${CLEAR_FALLBACK_CLASS} ${className}`}
    >
      <GlassLayer
        material="clear"
        tint={tint}
        droplet={apart ? 'apart' : 'merged'}
        swell
        pulse={landed}
        pulseHold={swollen}
      />
      <style href="liquid-glass-letters" precedence="default">
        {LETTERS_CSS}
      </style>

      <span
        aria-hidden
        className={`relative -m-4 box-content inline-flex overflow-hidden p-4 transition-[width] ${EASE_CLASS}`}
        style={{ width: labelWidth, ...LABEL_MASK, ...BEND }}
      >
        <span ref={sizerRef} className="invisible absolute">
          {label}
        </span>
        {spelled ? (
          <span key={status}>
            {Array.from(label, (char, i) => (
              <span
                key={i}
                {...(touched ? { 'data-glass-letter': '' } : {})}
                style={{ '--glass-c': i } as CSSProperties}
              >
                {char}
              </span>
            ))}
          </span>
        ) : (
          <span key={status} {...swap}>
            {label}
          </span>
        )}
      </span>

      <span
        aria-hidden
        className={`shrink-0 transition-[width] ${EASE_CLASS}`}
        style={{ width: apart ? s.apart - s.merged : 0 }}
      />

      {apart && (
        <span
          aria-hidden
          data-glass-fallback=""
          className="pointer-events-none absolute inset-y-2 w-px bg-current opacity-20"
          style={{ right: s.cap }}
        />
      )}

      <span
        aria-hidden
        data-glass-drop=""
        className={`pointer-events-none absolute top-0 right-0 flex items-center justify-center transition-[translate] [&_svg]:shrink-0 ${EASE_CLASS} ${s.drop}`}
        style={{ ...BEND, translate: apart ? undefined : `${-MERGED_SHIFT}px` }}
      >
        <span key={status} className="flex" {...swap}>
          {status === 'pending' ? (
            <SpinnerIcon />
          ) : status === 'success' ? (
            <CheckIcon />
          ) : (
            <ArrowIcon />
          )}
        </span>
      </span>

      <span className="sr-only">{idleLabel}</span>
      <span role="status" className="sr-only">
        {liveAnnouncement}
      </span>
    </button>
  )
}
