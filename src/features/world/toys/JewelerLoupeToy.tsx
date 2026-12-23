import type { ToyRendererProps } from './types'

export function JewelerLoupeToy({ docked }: ToyRendererProps) {
  return (
    <div className={`toy-surface toy-jeweler-loupe ${docked ? 'is-docked' : ''}`}>
      <svg viewBox="0 0 120 120" className="toy-svg" aria-hidden="true">
        <circle cx="60" cy="60" r="56.5" className="loupe-collar" />
        <circle cx="60" cy="60" r="47.5" className="loupe-chamfer" />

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
