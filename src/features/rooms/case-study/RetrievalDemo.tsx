import { useState } from 'react'
import type { Lang } from '@/domain'
import { DemoStage } from './DemoStage'

const examples = {
  en: {
    label: 'Sample chat',
    title: ['Chat with', 'your docs.'],
    question: 'What’s the return window?',
    search: 'I found the store’s return policy. It covers the deadline and what you’ll need.',
    answer: 'You have 30 days from delivery. Keep your receipt and leave the item unused.',
    citation: 'Returns policy, §2',
    source: '“We accept unused items with proof of purchase within 30 days of delivery.”',
    stages: ['Search', 'Answer', 'Source'],
    actions: ['See answer', 'View source', 'Replay'],
  },
  zh: {
    label: '对话示例',
    title: ['和文档', '聊一聊。'],
    question: '签收后多久可以退货？',
    search: '我找到了商店的退货政策，里面列出了退货期限和所需凭证。',
    answer: '签收后 30 天内可以退货。请保留购物凭证，并确保商品未经使用。',
    citation: '退货政策第 2 条',
    source: '「自签收之日起 30 天内，顾客可凭购物凭证退回未经使用的商品。」',
    stages: ['检索', '回答', '原文'],
    actions: ['查看回答', '查看原文', '重新演示'],
  },
}

export function RetrievalDemo({ lang }: { readonly lang: Lang }) {
  const [step, setStep] = useState(0)
  const copy = examples[lang]
  return (
    <DemoStage
      project="ai-rag"
      label={copy.label}
      title={copy.title}
      action={copy.actions[step]!}
      replay={step === 2}
      onAction={() => setStep((step + 1) % 3)}
    >
      <div className="rag-chat">
        <div className="rag-bar">
          <span aria-hidden="true" />
          {copy.label}
        </div>
        <p className="rag-question">{copy.question}</p>
        <div aria-live="polite" aria-atomic="true">
          <div key={step} className="retrieval-message">
            <strong>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M10 3Q11 12 20 13Q11 14 10 23Q9 14 0 13Q9 12 10 3M19 0Q19.5 4.5 24 5Q19.5 5.5 19 10Q18.5 5.5 14 5Q18.5 4.5 19 0" />
              </svg>
              {copy.stages[step]}
              <small>0{step + 1} / 03</small>
            </strong>
            <p>{[copy.search, copy.answer, copy.source][step]}</p>
            <span className="rag-citation">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h4" />
              </svg>
              {copy.citation}
            </span>
          </div>
        </div>
      </div>
    </DemoStage>
  )
}
