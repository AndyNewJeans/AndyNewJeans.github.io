import type { ReactNode } from 'react'
import type { ProjectRoomId } from '@/domain'
import { Specimen } from '@/features/specimens'

interface DemoProps {
  project: ProjectRoomId
  label: string
  title: readonly string[]
  action: string
  replay?: boolean
  onAction: () => void
  children: ReactNode
}

export function DemoStage({
  project,
  label,
  title,
  action,
  replay,
  onAction,
  children,
}: DemoProps) {
  return (
    <aside className="demo-stage" aria-label={label}>
      <div className="demo-pitch">
        <Specimen id={project} className="demo-creature" />
        <p>
          {title[0]} <span>{title[1]}</span>
        </p>
      </div>
      {children}
      <div className="demo-controls">
        <button type="button" onClick={onAction}>
          {action} <span aria-hidden="true">{replay ? '↺' : '→'}</span>
        </button>
      </div>
    </aside>
  )
}
