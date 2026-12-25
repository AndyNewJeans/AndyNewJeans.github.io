import type { Lang } from '@/domain'

type NotesProps = { readonly lang: Lang; readonly kept: string; readonly next: string }

export function StoryNotes({ lang, kept, next }: NotesProps) {
  return (
    <div className="case-ps story-notes" data-sec="details" data-rise="">
      <section className="studio-card">
        <h2>{lang === 'zh' ? '值得保留的设计' : 'What I’d keep'}</h2>
        <p>{kept}</p>
      </section>
      <section className="studio-card">
        <h2>{lang === 'zh' ? '下一步想验证的事' : 'What I’d test next'}</h2>
        <p>{next}</p>
      </section>
    </div>
  )
}
