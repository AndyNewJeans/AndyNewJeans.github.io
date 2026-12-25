import { useState } from 'react'
import type { Lang } from '@/domain'
import { DemoStage } from './DemoStage'

const examples = {
  en: {
    label: 'Sample workspace',
    title: ['Ask once.', 'Share an app.'],
    question: 'Build a dashboard for our support queue.',
    stages: [
      ['Query tools', 'I found 24 tickets in the team inbox. I can group them by status.', 'Team inbox'],
      ['Run code', 'I counted 18 resolved tickets and 6 open ones. The dashboard is ready to share.', 'summary.py'],
      ['App published', 'The team can now open the dashboard in this workspace.', 'Support queue'],
    ],
    actions: ['Run code', 'Publish app', 'Replay'],
    resolved: 'Resolved',
    open: 'Open',
  },
  zh: {
    label: '工作空间示例',
    title: ['说出需求，', '分享应用。'],
    question: '帮团队做一个工单看板。',
    stages: [
      ['查询工具', '我在团队收件箱找到了 24 张工单，可以按处理状态分组。', '团队收件箱'],
      ['运行代码', '统计完成。18 张已解决，6 张待处理。看板可以发布了。', 'summary.py'],
      ['应用已发布', '团队成员现在可以在工作空间里打开这个看板。', '工单看板'],
    ],
    actions: ['运行代码', '发布应用', '重新演示'],
    resolved: '已解决',
    open: '待处理',
  },
} as const

export default function AgentDemo({ lang }: { readonly lang: Lang }) {
  const [step, setStep] = useState(0)
  const copy = examples[lang]
  const [stage, message, artifact] = copy.stages[step]!
  const published = step === copy.stages.length - 1
  return (
    <DemoStage
      project="agents"
      label={copy.label}
      title={copy.title}
      action={copy.actions[step]!}
      replay={published}
      onAction={() => setStep((step + 1) % copy.stages.length)}
    >
      <div className="agent-chat">
        <div className="agent-bar">
          <span aria-hidden="true" />
          {copy.label}
        </div>
        <p className="agent-question">{copy.question}</p>
        <div className="agent-message" aria-live="polite" aria-atomic="true">
          <strong>
            <span aria-hidden="true">✦</span>
            {stage}
            <small>0{step + 1} / 03</small>
          </strong>
          <p>{message}</p>
          <div className="agent-artifact">
            {artifact}
            {published && (
              <div className="queue-summary">
                <span>{copy.resolved} 18</span>
                <span>{copy.open} 6</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </DemoStage>
  )
}
