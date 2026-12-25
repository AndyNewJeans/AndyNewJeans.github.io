import {
  GITHUB_HANDLE,
  GITHUB_URL,
  STACK_COPY,
  t,
  type Lang,
  type StackContent,
} from '@/domain'
import { GitHubIcon, RoomIcon } from '@/features/icons'
import { RoomHeading } from '../RoomHeading'
import { useToolkit } from './useToolkit'

export interface StackRoomProps {
  readonly active: boolean
  readonly lang: Lang
  readonly content: StackContent
}

export function StackRoom({ active, lang, content }: StackRoomProps) {
  const { activePreviewId, modalId, dialogRef, bindCard, dismiss } = useToolkit(active)
  const modalCategory = modalId && content.categories.find(category => category.id === modalId)
  const cards = content.categories.map((cat) => (
    <button
      key={cat.id}
      type="button"
      className={activePreviewId === cat.id ? 'stack-card is-preview' : 'stack-card'}
      data-category={cat.id}
      aria-label={t(cat.title, lang)}
      aria-haspopup="dialog"
      {...bindCard(cat.id)}
    >
      <img
        className="tool-model"
        src={`/toolkit/${cat.id}.webp`}
        alt=""
        draggable={false}
        loading="lazy"
      />
      <span className="stack-caption">{t(cat.title, lang)}</span>
      <span className="stack-preview" aria-hidden="true">
        {cat.items.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </span>
    </button>
  ))

  return (
    <div className="stack-spread">
      <div className="stack-intro-col" data-reveal="">
        <RoomIcon id="stack" className="stack-charm" />
        <RoomHeading active={active} className="display-title">
          {t(content.title, lang)}
        </RoomHeading>
        <p className="stack-line">{t(content.line, lang)}</p>
        <a
          className="stack-gh-link"
          href={GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <GitHubIcon className="size-4" />
          {GITHUB_HANDLE}
          <span aria-hidden="true">↗</span>
        </a>
      </div>

      <div className="stack-gallery" data-reveal="">
        <div className="stack-row">{cards.slice(0, 3)}</div>
        <div className="stack-row">{cards.slice(3)}</div>
      </div>

      <dialog
        ref={dialogRef}
        className="stack-details"
        aria-labelledby="tool-title"
        closedby="any"
        onClose={event => {
          if (modalId && !event.currentTarget.open) dismiss()
        }}
      >
        {modalCategory && (
          <>
            <button
              className="stack-close"
              type="button"
              aria-label={t(STACK_COPY.close, lang)}
              onClick={dismiss}
            >
              <svg
                viewBox="0 0 20 20"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M5 5l10 10M5 15 15 5" />
              </svg>
            </button>
            <div className="stack-detail-heading" data-category={modalCategory.id}>
              <img
                className="tool-model"
                src={`/toolkit/${modalCategory.id}.webp`}
                alt=""
                draggable={false}
              />
              <h2 id="tool-title">{t(modalCategory.title, lang)}</h2>
            </div>
            <ul className="stack-tools" role="list">
              {modalCategory.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        )}
      </dialog>
    </div>
  )
}
