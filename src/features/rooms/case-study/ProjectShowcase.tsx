import type { ComponentType } from 'react'
import type { Lang, ProjectRoomId } from '@/domain'
import { AgentDemo } from './AgentDemo'
import { OperationsDemo } from './OperationsDemo'
import { TelemetryDemo } from './TelemetryDemo'

type DemoProps = { readonly lang: Lang }

const demos = {
  agents: AgentDemo,
  operations: OperationsDemo,
  telemetry: TelemetryDemo,
} satisfies Record<ProjectRoomId, ComponentType<DemoProps>>

export default function ProjectShowcase({
  project,
  lang,
}: DemoProps & { readonly project: ProjectRoomId }) {
  const Demo = demos[project]
  return <Demo lang={lang} />
}
