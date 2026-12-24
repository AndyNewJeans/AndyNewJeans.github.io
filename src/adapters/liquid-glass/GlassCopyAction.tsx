import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import type { GlassOptics } from '@/components/liquid-glass/glass-layer'
import { useCopyAction, type CopyActionStatus } from '@/platform'
import { measureGlassHost } from './measureBridge'
import type { GlassCopyActionProps } from './types'

const GlassLayer = lazy(() =>
  import('@/components/liquid-glass/glass-layer')
    .then((m) => ({ default: m.GlassLayer }))
    .catch(() => ({ default: () => <></> })),
)

const SIZES = {
  sm: {
    host: 'h-[34px] pl-3 pr-3.5 gap-1.5 text-[12.5px]',
    icon: 'size-3.5',
  },
  md: {
    host: 'h-10 pl-3.5 pr-4 gap-2 text-sm',
    icon: 'size-4',
  },
  lg: {
    host: 'h-12 pl-4 pr-5 gap-2 text-[15px]',
    icon: 'size-[18px]',
  },
} as const

const FALLBACK_SURFACE_CLASS =
  'border border-[var(--line-strong)] bg-[var(--surface)] shadow-sm backdrop-blur-md'

const COPY_PILL_OPTICS: GlassOptics = {
  borderColor: '#ffffff',
  borderAlpha: 0.82,
  outlineColor: '#171614',
  outlineAlpha: 0.08,
  refraction: 0.52,
  dispersion: 0.08,
  light: 0.82,
  rim: 0.76,
  bevel: 0.78,
  shadow: 0.34,
  shadowSoftness: 0.52,
  shadowOffset: 0.22,
  cursorLight: true,
  dark: {
    tintColor: '#4c515c',
    tint: 0.58,
    borderColor: '#ffffff',
    borderAlpha: 0.22,
    outlineColor: '#000000',
    outlineAlpha: 0.28,
  },
}

const LETTERS_CSS = `
@keyframes glass-letter{from{opacity:0;filter:blur(6px)}}
[data-glass-letter]{animation:glass-letter var(--glass-letter-time,.32s) var(--glass-letter-ease,ease-out) both;animation-delay:calc(var(--glass-c,0) * .01s)}
@keyframes glass-fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){[data-glass-letter]{animation:glass-fade .15s ease-out both}}
`

const fade = (to: string) =>
  `linear-gradient(${to},transparent,#000 6px,#000 calc(100% - 6px),transparent)`

const LABEL_MASK: CSSProperties = {
  maskImage: `${fade('to right')},${fade('to bottom')}`,
  maskComposite: 'intersect',
  WebkitMaskImage: `${fade('to right')},${fade('to bottom')}`,
  WebkitMaskComposite: 'source-in',
}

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

function CopyStatusIcon({ status }: { readonly status: CopyActionStatus }) {
  if (status === 'pending') {
    return (
      <svg {...SVG_BASE} strokeWidth="2.2" data-glass-spin="">
        <path d="M21 12a9 9 0 1 1-6.22-8.56" />
      </svg>
    )
  }
  if (status === 'success') {
    return (
      <svg {...SVG_BASE} strokeWidth="2.4">
        <path data-glass-draw="" d="M4.5 12.75l6 6 9-13.5" />
      </svg>
    )
  }
  if (status === 'error') {
    return (
      <svg {...SVG_BASE} strokeWidth="2">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v4" />
        <path d="M12 16h.01" />
      </svg>
    )
  }
  return (
    <svg {...SVG_BASE} strokeWidth="1.9">
      <rect x="9" y="9" width="11" height="11" rx="2.5" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function CopyLabelTrack({
  label,
  status,
  touched,
  sizerRef,
  labelWidth,
}: {
  readonly label: ReactNode
  readonly status: CopyActionStatus
  readonly touched: boolean
  readonly sizerRef: RefObject<HTMLSpanElement | null>
  readonly labelWidth: number | undefined
}) {
  const spelled = typeof label === 'string'
  const swap = touched ? { 'data-glass-in': '' } : {}
  const letterAttr = touched ? { 'data-glass-letter': '' } : {}

  return (
    <span
      aria-hidden
      className={`relative -m-2 box-content inline-flex items-center overflow-hidden p-2 leading-none transition-[width] ${EASE_CLASS}`}
      style={{ width: labelWidth, ...LABEL_MASK }}
    >
      <span ref={sizerRef} className="invisible absolute leading-none">
        {label}
      </span>
      {spelled ? (
        <span key={status} className="inline-flex leading-none">
          {Array.from(label, (char, i) => (
            <span key={i} {...letterAttr} style={{ '--glass-c': i } as CSSProperties}>
              {char}
            </span>
          ))}
        </span>
      ) : (
        <span key={status} className="inline-flex leading-none" {...swap}>
          {label}
        </span>
      )}
    </span>
  )
}

/**
 * Single-pill tactile Liquid Glass copy action built directly on <GlassLayer />,
 * seated concentrically inside recessed tray sockets without detached droplet overflow.
 */
export function GlassCopyAction({
  idleLabel,
  pendingLabel,
  successLabel,
  errorLabel,
  onCopy,
  onCopySuccess,
  onCopyError,
  resetAfter = 2200,
  size = 'sm',
  tint = 0.72,
  className = '',
}: GlassCopyActionProps) {
  const s = SIZES[size]
  const [labelWidth, setLabelWidth] = useState<number>()

  const buttonRef = useRef<HTMLButtonElement>(null)
  const sizerRef = useRef<HTMLSpanElement>(null)

  const { status, label, announcement, isBusy, isLocked, touched, trigger } =
    useCopyAction({
      idleLabel,
      pendingLabel,
      successLabel,
      errorLabel,
      onCopy,
      onCopySuccess,
      onCopyError,
      resetAfter,
    })

  useEffect(() => {
    const el = sizerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setLabelWidth(el.offsetWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Re-measure glass backdrop once an enclosing room reveal animation settles
  useEffect(() => {
    const button = buttonRef.current
    const revealAncestor = button?.closest<HTMLElement>('[data-reveal]')
    if (!button || !revealAncestor) return
    const onRevealEnd = (event: TransitionEvent) => {
      if (event.target === revealAncestor && event.propertyName === 'transform') {
        measureGlassHost(button)
      }
    }
    revealAncestor.addEventListener('transitionend', onRevealEnd)
    return () => revealAncestor.removeEventListener('transitionend', onRevealEnd)
  }, [])

  const swap = touched ? { 'data-glass-in': '' } : {}
  const iconToneClass =
    status === 'success'
      ? 'text-[var(--emerald)]'
      : status === 'error'
        ? 'text-[var(--accent)]'
        : 'text-[var(--ink-muted)]'

  return (
    <button
      ref={buttonRef}
      type="button"
      data-glass-host=""
      data-glass-tempo="quick"
      data-state={status}
      aria-busy={isBusy}
      aria-disabled={isLocked || undefined}
      onClick={trigger}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap text-[var(--ink)] outline-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:cursor-default ${s.host} ${FALLBACK_SURFACE_CLASS} ${className}`}
    >
      <Suspense fallback={null}>
        <GlassLayer
          material="clear"
          tint={tint}
          blur={4}
          droplet="none"
          swell={false}
          pull={false}
          optics={COPY_PILL_OPTICS}
        />
      </Suspense>
      <style href="liquid-glass-letters" precedence="default">
        {LETTERS_CSS}
      </style>

      <span
        aria-hidden
        className={`inline-flex shrink-0 items-center justify-center transition-colors ${EASE_CLASS} ${s.icon} ${iconToneClass} [&_svg]:size-full`}
      >
        <span key={status} className="flex size-full items-center justify-center" {...swap}>
          <CopyStatusIcon status={status} />
        </span>
      </span>

      <CopyLabelTrack
        label={label}
        status={status}
        touched={touched}
        sizerRef={sizerRef}
        labelWidth={labelWidth}
      />

      <span className="sr-only">{idleLabel}</span>
      <output className="sr-only">{announcement}</output>
    </button>
  )
}
