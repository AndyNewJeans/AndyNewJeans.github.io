import { useState, type ComponentType } from 'react'
import type { Lang, ProjectRoomId } from '@/domain'
import { DemoStage } from './DemoStage'
import { RetrievalDemo } from './RetrievalDemo'

type DemoProps = { readonly lang: Lang }

function OrderDemo({ lang }: DemoProps) {
  const [step, setStep] = useState(0)
  const zh = lang === 'zh'
  const label = zh ? '订单示例' : 'Sample order'
  const stages = zh ? ['新消息', '待核对', '已确认'] : ['New message', 'In review', 'Confirmed']
  const actions = zh
    ? ['提取订单', '确认示例', '重新演示']
    : ['Extract order', 'Confirm sample', 'Replay']
  return (
    <DemoStage
      project="order-flow"
      label={label}
      title={zh ? ['从消息', '到订单。'] : ['Message', 'to order.']}
      action={actions[step]!}
      replay={step === 2}
      onAction={() => setStep((step + 1) % 3)}
    >
      <div className="order-pad">
        <div className="order-ticket" aria-live="polite" aria-atomic="true">
          <div className="order-row">
            <strong>{label}</strong>
            <span>#024</span>
          </div>
          <p className="order-note">
            {zh
              ? '“明天请送 3 盆薄荷和 2 盆罗勒，谢谢！”'
              : '“Could you send 3 mint plants and 2 basil plants tomorrow? Thanks!”'}
          </p>
          {step === 0 ? (
            <div className="order-placeholder" aria-hidden="true" />
          ) : (
            <div className="order-items">
              <div className="order-row">
                <span>{zh ? '薄荷' : 'Mint'}</span>
                <b>× 3</b>
              </div>
              <div className="order-row">
                <span>{zh ? '罗勒' : 'Basil'}</span>
                <b>× 2</b>
              </div>
              <div className="order-row">
                <span>{zh ? '配送' : 'Delivery'}</span>
                <b>{zh ? '明天' : 'Tomorrow'}</b>
              </div>
            </div>
          )}
          <div className="order-row order-status" data-confirmed={step === 2}>
            <strong>
              {step === 2 && '✓ '}
              {stages[step]}
            </strong>
            <span className="barcode" aria-hidden="true" />
          </div>
        </div>
      </div>
    </DemoStage>
  )
}

const daily = [38, 62, 43, 79, 65, 88, 57]
const weekly = [241, 331, 307, daily.reduce((sum, n) => sum + n, 0)]

function AnalyticsDemo({ lang }: DemoProps) {
  const [month, setMonth] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const zh = lang === 'zh'
  const label = zh ? '示例数据' : 'Sample data'
  const values = month ? weekly : daily
  const days = zh ? ['一', '二', '三', '四', '五', '六', '日'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  const range = month ? (zh ? '近 4 周' : 'Last 4 weeks') : zh ? '近 7 天' : 'Last 7 days'
  const period = (i: number) =>
    month
      ? zh
        ? '第 ' + (i + 1) + ' 周'
        : 'Week ' + (i + 1)
      : zh
        ? '周' + days[i]
        : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]
  const total = values.reduce((sum, n) => sum + n, 0)
  return (
    <DemoStage
      project="analytics"
      label={label}
      title={zh ? ['每天一眼', '看懂趋势。'] : ['Spot the', 'patterns.']}
      action={month ? (zh ? '查看 7 天' : 'View 7 days') : zh ? '查看 4 周' : 'View 4 weeks'}
      onAction={() => {
        setMonth(!month)
        setSelected(null)
      }}
    >
      <div className="activity-panel">
        <div className="activity-label">
          <span>{label}</span>
          <span>{range}</span>
        </div>
        <div className="activity-metric" aria-live="polite" aria-atomic="true">
          <strong>{(selected === null ? total : values[selected]!).toLocaleString('en-US')}</strong>
          <span>
            {zh ? '订单' : 'Orders'} ·{' '}
            {selected === null ? (zh ? '合计' : 'Total') : period(selected)}
          </span>
        </div>
        <div className="activity-bars">
          {values.map((v, i) => (
            <button
              key={period(i)}
              type="button"
              aria-label={period(i) + ' · ' + v}
              aria-pressed={i === selected}
              onClick={() => setSelected(i === selected ? null : i)}
            >
              <span style={{ height: (v / (month ? 500 : 100)) * 80 + '%' }} />
              {month ? (zh ? '第' + (i + 1) + '周' : 'W' + (i + 1)) : days[i]}
            </button>
          ))}
        </div>
      </div>
    </DemoStage>
  )
}

const demos = {
  'ai-rag': RetrievalDemo,
  'order-flow': OrderDemo,
  analytics: AnalyticsDemo,
} satisfies Record<ProjectRoomId, ComponentType<DemoProps>>

export default function ProjectShowcase({
  project,
  lang,
}: DemoProps & { readonly project: ProjectRoomId }) {
  const Demo = demos[project]
  return <Demo lang={lang} />
}
