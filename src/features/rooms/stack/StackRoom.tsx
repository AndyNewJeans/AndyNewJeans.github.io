import { useEffect, useLayoutEffect, useReducer, useRef } from 'react'
import { useMediaQuery } from '@/platform'
import {
  GITHUB_HANDLE,
  GITHUB_URL,
  STACK_COPY,
  t,
  type Lang,
  type StackCategoryId,
  type StackContent,
} from '@/domain'
import { GitHubIcon, Specimen } from '@/features/specimens'

const PREVIEW_MEDIA_QUERY = '(min-width: 701px)'
const HOVER_OPEN_DELAY_MS = 90
const HOVER_CLOSE_DELAY_MS = 100

export interface StackRoomProps {
  readonly active: boolean
  readonly lang: Lang
  readonly content: StackContent
  readonly headingRef?: (el: HTMLHeadingElement | null) => void
}

type Interaction =
  | { mode: 'idle' }
  | { mode: 'hover' | 'focus' | 'modal'; id: StackCategoryId }

type Action =
  | { type: 'hover'; id: StackCategoryId | null }
  | { type: 'focus' | 'blur' | 'open'; id: StackCategoryId }
  | { type: 'dismiss' }

const idle: Interaction = { mode: 'idle' }

function interact(state: Interaction, action: Action): Interaction {
  if (action.type === 'dismiss') return idle
  if (state.mode === 'modal') return state

  switch (action.type) {
    case 'open':
      return { mode: 'modal', id: action.id }
    case 'focus':
      return { mode: 'focus', id: action.id }
    case 'blur':
      return state.mode === 'focus' && state.id === action.id ? idle : state
    case 'hover':
      if (state.mode === 'focus') return state
      return action.id ? { mode: 'hover', id: action.id } : idle
  }
}

export function StackRoom({ active, lang, content, headingRef }: StackRoomProps) {
  const wide = useMediaQuery(active ? PREVIEW_MEDIA_QUERY : null)
  const [state, dispatch] = useReducer(interact, idle)
  const timer = useRef<number | undefined>(undefined)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const restoringFocus = useRef(false)
  const preview = state.mode === 'focus' || state.mode === 'hover'
  const activePreviewId = preview ? state.id : null
  const modalCategory = state.mode === 'modal'
    ? content.categories.find(cat => cat.id === state.id)
    : null

  if ((!active && state.mode !== 'idle') || (!wide && preview)) {
    dispatch({ type: 'dismiss' })
  }

  function scheduleHover(id: StackCategoryId | null) {
    if (!active || !wide || state.mode === 'modal' || state.mode === 'focus') return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(
      () => dispatch({ type: 'hover', id }),
      id === null ? HOVER_CLOSE_DELAY_MS : HOVER_OPEN_DELAY_MS,
    )
  }

  useLayoutEffect(() => {
    if (!active || !wide) return
    return () => window.clearTimeout(timer.current)
  }, [active, wide])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (modalCategory) {
      if (!dialog.open) dialog.showModal()
      return
    }

    // Native dismissal and the close button share the same focus restoration.
    const button = trigger.current
    trigger.current = null
    restoringFocus.current = true
    try {
      if (dialog.open) dialog.close()
      if (active && button?.isConnected && document.activeElement !== button) {
        button.focus({ preventScroll: true })
      }
    } finally {
      restoringFocus.current = false
    }
  }, [active, modalCategory])

  useEffect(() => {
    if (!active || state.mode === 'idle') return
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.metaKey || event.ctrlKey || event.altKey) return
      event.preventDefault()
      event.stopPropagation()
      window.clearTimeout(timer.current)
      dispatch({ type: 'dismiss' })
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [active, state.mode])

  const cards = content.categories.map((cat) => (
    <button
      key={cat.id}
      type="button"
      className={activePreviewId === cat.id ? 'stack-card is-preview' : 'stack-card'}
      data-category={cat.id}
      aria-label={t(cat.title, lang)}
      aria-haspopup="dialog"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') scheduleHover(cat.id)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') scheduleHover(null)
      }}
      onFocus={(event) => {
        if (!active || !wide || restoringFocus.current) return
        if (!event.currentTarget.matches(':focus-visible')) return
        window.clearTimeout(timer.current)
        dispatch({ type: 'focus', id: cat.id })
      }}
      onBlur={() => dispatch({ type: 'blur', id: cat.id })}
      onClick={event => {
        if (!active) return
        window.clearTimeout(timer.current)
        trigger.current = event.currentTarget
        dispatch({ type: 'open', id: cat.id })
      }}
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
        <Specimen id="stack" className="stack-frog" />
        <h1
          ref={headingRef}
          id={active ? 'room-heading' : undefined}
          className="display-title"
          tabIndex={active ? -1 : undefined}
        >
          {t(content.title, lang)}
        </h1>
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
          if (state.mode === 'modal' && !event.currentTarget.open) dispatch({ type: 'dismiss' })
        }}
      >
        {modalCategory && (
          <>
            <button
              className="stack-close"
              type="button"
              aria-label={t(STACK_COPY.close, lang)}
              onClick={() => dispatch({ type: 'dismiss' })}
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
