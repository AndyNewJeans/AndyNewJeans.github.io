import { useState } from 'react'
import type { Lang } from '@/domain'
import { DemoStage } from './DemoStage'

const examples = {
  en: {
    label: 'Sample daily report',
    title: ['Report offline.', 'Sync later.'],
    stages: ['Offline draft', 'Saved on device', 'Ready for review', 'Reconciled'],
    actions: ['Save offline', 'Reconnect & sync', 'Reconcile', 'Replay'],
    notes: [
      'The shift is over. The phone is offline.',
      'The report is on this phone. It will sync when you reconnect.',
      'The admin can now compare the report with the ledger.',
      'The ledger and the report match. No difference to review.',
    ],
    fields: ['Cash', 'Card', 'Reported total', 'Ledger total', 'Difference'],
    staff: 'Staff',
    admin: 'Admin',
  },
  zh: {
    label: '日报示例',
    title: ['离线填报，', '联网对账。'],
    stages: ['离线草稿', '已存到本机', '待核对', '已对账'],
    actions: ['离线保存', '联网同步', '核对账目', '重新演示'],
    notes: [
      '今天的班次结束了，手机还没连上网络。',
      '日报已保存在手机上，恢复网络后即可同步。',
      '管理员现在可以对照账本核对日报。',
      '日报和账本金额一致，没有差额。',
    ],
    fields: ['现金', '刷卡', '日报合计', '账本合计', '差额'],
    staff: '员工',
    admin: '管理员',
  },
} as const

const cash = 420
const card = 860
const ledger = 1280
const total = cash + card

export function OperationsDemo({ lang }: { readonly lang: Lang }) {
  const [step, setStep] = useState(0)
  const copy = examples[lang]
  const synced = step >= 2
  const reconciled = step === 3
  const [cashLabel, cardLabel, reportLabel, ledgerLabel, differenceLabel] = copy.fields
  const rows: [string, number | null][] = synced
    ? [[reportLabel, total], [ledgerLabel, ledger], [differenceLabel, reconciled ? total - ledger : null]]
    : [[cashLabel, cash], [cardLabel, card], [reportLabel, total]]

  return (
    <DemoStage
      project="operations"
      label={copy.label}
      title={copy.title}
      action={copy.actions[step]!}
      replay={reconciled}
      onAction={() => setStep((step + 1) % copy.stages.length)}
    >
      <div className="report-pad">
        <div className="report-sheet" aria-live="polite" aria-atomic="true">
          <div className="report-row">
            <strong>{copy.label}</strong>
            <span>HKD</span>
          </div>
          <p className="report-note">{copy.notes[step]}</p>
          <div className="report-items">
            {rows.map(([field, amount]) => (
              <div className="report-row" key={field}>
                <span>{field}</span>
                <b>{amount === null ? '—' : amount.toLocaleString('en-US')}</b>
              </div>
            ))}
          </div>
          <div className="report-row report-status" data-confirmed={reconciled}>
            <strong>{reconciled && '✓ '}{copy.stages[step]}</strong>
            <span>{synced ? copy.admin : copy.staff}</span>
          </div>
        </div>
      </div>
    </DemoStage>
  )
}
