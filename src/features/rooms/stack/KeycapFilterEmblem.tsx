import { STACK_COPY, t, type KeycapId, type KeycapSpec, type Lang } from '@/domain'
import { CornerHardware } from '@/features/specimens'

export interface KeycapFilterEmblemProps {
  readonly lang: Lang
  readonly keycaps: readonly KeycapSpec[]
  readonly selectedKeycap: KeycapId | null
  readonly onToggleKeycap: (id: KeycapId) => void
}

export function KeycapFilterEmblem({
  lang,
  keycaps,
  selectedKeycap,
  onToggleKeycap,
}: KeycapFilterEmblemProps) {
  return (
    <div
      className="stack-anchor-emblem"
      role="group"
      aria-label={t(STACK_COPY.filterAria, lang)}
    >
      <CornerHardware variant="brass" />
      {keycaps.map((cap) => {
        const isPressed = selectedKeycap === cap.id
        return (
          <button
            key={cap.id}
            type="button"
            className={`anchor-tile ${cap.emblemTone} ${isPressed ? 'is-pressed' : ''}`}
            aria-pressed={isPressed}
            onClick={() => onToggleKeycap(cap.id)}
          >
            {cap.label}
          </button>
        )
      })}
    </div>
  )
}
