import type { ComponentType } from 'react'
import type { Lang, ProjectRoomId } from '@/domain'
import { AgentDemo } from './AgentDemo'
import { OperationsDemo } from './OperationsDemo'

type DemoId = Exclude<ProjectRoomId, 'plotline'>
type DemoProps = { readonly lang: Lang }

const demos = {
  agents: AgentDemo,
  operations: OperationsDemo,
} satisfies Record<DemoId, ComponentType<DemoProps>>

export default function ProjectShowcase({
  project,
  lang,
}: DemoProps & { readonly project: DemoId }) {
  const Demo = demos[project]
  return <Demo lang={lang} />
}
