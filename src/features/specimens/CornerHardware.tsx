export type HardwareVariant = 'brass' | 'steel' | 'magnet'

export interface CornerHardwareProps {
  readonly variant: HardwareVariant
  readonly className?: string
}

const CORNERS = ['tl', 'tr', 'bl', 'br'] as const

export function CornerHardware({ variant, className }: CornerHardwareProps) {
  const extra = className ? ` ${className}` : ''
  return (
    <>
      {CORNERS.map((corner) => (
        <span
          key={corner}
          className={`hw-dot hw-${variant} ${corner}${extra}`}
          data-variant={variant}
          aria-hidden="true"
        />
      ))}
    </>
  )
}
