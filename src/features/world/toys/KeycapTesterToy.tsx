import { useState } from 'react'
import { SWITCH_KEYCAPS, type KeycapId } from '@/domain'
import type { ToyRendererProps } from './types'

export function KeycapTesterToy({ docked }: ToyRendererProps) {
  const [pressedId, setPressedId] = useState<KeycapId | null>(null)
  const activePressedId = docked ? null : pressedId

  return (
    <div
      className={`toy-surface toy-switch-tester ${docked ? 'is-docked' : ''}`}
      onPointerLeave={() => setPressedId(null)}
    >
      {!docked && (
        <>
          <span className="acrylic-screw tl" aria-hidden="true" />
          <span className="acrylic-screw tr" aria-hidden="true" />
          <span className="acrylic-screw bl" aria-hidden="true" />
          <span className="acrylic-screw br" aria-hidden="true" />
        </>
      )}

      <div className="keycap-grid">
        {SWITCH_KEYCAPS.map((cap) => (
          <span
            key={cap.id}
            className={`pbt-keycap tone-${cap.toyTone} ${activePressedId === cap.id ? 'is-pressed' : ''}`}
            onPointerEnter={() => {
              if (!docked) setPressedId(cap.id)
            }}
            onPointerLeave={() => {
              setPressedId((prev) => (prev === cap.id ? null : prev))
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
