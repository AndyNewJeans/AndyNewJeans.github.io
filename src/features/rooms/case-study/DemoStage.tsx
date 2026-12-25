import type { ReactNode } from 'react'
import type { ProjectRoomId } from '@/domain'
import { RoomIcon } from '@/features/icons'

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
        <RoomIcon id={project} className="demo-charm" />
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
