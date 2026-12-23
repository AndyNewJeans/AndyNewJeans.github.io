import { useCallback, useEffect, useRef, useState } from 'react'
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

function isWidePreviewViewport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(PREVIEW_MEDIA_QUERY).matches
  )
}

function isFocusVisible(element: HTMLElement): boolean {
  try {
    return element.matches(':focus-visible')
  } catch {
    return false
  }
}

export function StackRoom({ active, lang, content, headingRef }: StackRoomProps) {
  const [prevActive, setPrevActive] = useState(active)
  const [modalCategoryId, setModalCategoryId] = useState<StackCategoryId | null>(null)
  const [focusCategoryId, setFocusCategoryId] = useState<StackCategoryId | null>(null)
  const [hoverCategoryId, setHoverCategoryId] = useState<StackCategoryId | null>(null)

  if (prevActive !== active) {
    setPrevActive(active)
    if (!active) {
      setModalCategoryId(null)
      setFocusCategoryId(null)
      setHoverCategoryId(null)
    }
  }

  const hoverOpenTimerRef = useRef<number | null>(null)
  const hoverCloseTimerRef = useRef<number | null>(null)
  const activeRef = useRef(active)
  const modalOpenRef = useRef(false)
  const focusCategoryRef = useRef<StackCategoryId | null>(null)
  const restoringFocusRef = useRef(false)
  const triggerButtonRef = useRef<HTMLButtonElement | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const cancelHoverOpen = useCallback(() => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current)
      hoverOpenTimerRef.current = null
    }
  }, [])

  const cancelHoverClose = useCallback(() => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current)
      hoverCloseTimerRef.current = null
    }
  }, [])

  const cancelHoverTimers = useCallback(() => {
    cancelHoverOpen()
    cancelHoverClose()
  }, [cancelHoverClose, cancelHoverOpen])

  const dismissPreview = useCallback(() => {
    cancelHoverTimers()
    focusCategoryRef.current = null
    setFocusCategoryId(null)
    setHoverCategoryId(null)
  }, [cancelHoverTimers])

  const restoreTriggerFocus = useCallback(() => {
    const trigger = triggerButtonRef.current
    triggerButtonRef.current = null
    if (
      activeRef.current &&
      trigger &&
      trigger.isConnected &&
      document.activeElement !== trigger
    ) {
      restoringFocusRef.current = true
      try {
        trigger.focus({ preventScroll: true })
      } finally {
        restoringFocusRef.current = false
      }
    }
  }, [])

  const finalizeModalClose = useCallback(() => {
    restoreTriggerFocus()
    modalOpenRef.current = false
    setModalCategoryId(null)
  }, [restoreTriggerFocus])

  const closeModal = useCallback(() => {
    const el = dialogRef.current
    if (el?.open) {
      el.close()
    }
    finalizeModalClose()
  }, [finalizeModalClose])

  const openModal = useCallback(
    (categoryId: StackCategoryId, trigger: HTMLButtonElement) => {
      if (!activeRef.current) return
      cancelHoverTimers()
      focusCategoryRef.current = null
      setFocusCategoryId(null)
      setHoverCategoryId(null)
      triggerButtonRef.current = trigger
      modalOpenRef.current = true
      setModalCategoryId(categoryId)
    },
    [cancelHoverTimers],
  )

  const handleMouseEnter = useCallback(
    (categoryId: StackCategoryId) => {
      if (!activeRef.current || modalOpenRef.current || !isWidePreviewViewport()) return
      cancelHoverClose()
      cancelHoverOpen()
      hoverOpenTimerRef.current = window.setTimeout(() => {
        hoverOpenTimerRef.current = null
        if (!activeRef.current || modalOpenRef.current || !isWidePreviewViewport()) return
        setHoverCategoryId(categoryId)
      }, HOVER_OPEN_DELAY_MS)
    },
    [cancelHoverClose, cancelHoverOpen],
  )

  const handleMouseLeave = useCallback(() => {
    cancelHoverOpen()
    if (!activeRef.current || modalOpenRef.current) return
    if (focusCategoryRef.current !== null) {
      cancelHoverClose()
      setHoverCategoryId(null)
      return
    }
    cancelHoverClose()
    // Keep the row stable while crossing the gap to a neighboring tile.
    hoverCloseTimerRef.current = window.setTimeout(() => {
      hoverCloseTimerRef.current = null
      setHoverCategoryId(null)
    }, HOVER_CLOSE_DELAY_MS)
  }, [cancelHoverClose, cancelHoverOpen])

  const handleKeyboardFocus = useCallback(
    (categoryId: StackCategoryId) => {
      if (
        restoringFocusRef.current ||
        !activeRef.current ||
        modalOpenRef.current ||
        !isWidePreviewViewport()
      ) {
        return
      }
      cancelHoverTimers()
      setHoverCategoryId(null)
      focusCategoryRef.current = categoryId
      setFocusCategoryId(categoryId)
    },
    [cancelHoverTimers],
  )

  const handleKeyboardBlur = useCallback((categoryId: StackCategoryId) => {
    if (focusCategoryRef.current === categoryId) {
      focusCategoryRef.current = null
      setFocusCategoryId(null)
    }
  }, [])

  // Sync external refs, timers, and dialog state when leaving the room.
  useEffect(() => {
    activeRef.current = active
    if (!active) {
      cancelHoverTimers()
      focusCategoryRef.current = null
      triggerButtonRef.current = null
      modalOpenRef.current = false
      if (dialogRef.current?.open) {
        dialogRef.current.close()
      }
    }
  }, [active, cancelHoverTimers])

  useEffect(() => {
    return () => {
      cancelHoverTimers()
    }
  }, [cancelHoverTimers])

  // Clear preview whenever viewport drops below the desktop preview breakpoint.
  useEffect(() => {
    if (!active) return
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const wide = window.matchMedia(PREVIEW_MEDIA_QUERY)
    const handleViewportChange = (event: MediaQueryListEvent) => {
      const matches = typeof event.matches === 'boolean' ? event.matches : wide.matches
      if (!matches) {
        dismissPreview()
      }
    }
    wide.addEventListener('change', handleViewportChange)
    return () => {
      wide.removeEventListener('change', handleViewportChange)
    }
  }, [active, dismissPreview])

  const modalCategory =
    modalCategoryId === null
      ? null
      : (content.categories.find((cat) => cat.id === modalCategoryId) ?? null)

  const activePreviewId: StackCategoryId | null = modalCategory
    ? null
    : (focusCategoryId ?? hoverCategoryId)

  // Dismiss modal or active preview on Escape without triggering the page-level Home shortcut.
  useEffect(() => {
    if (!active || (!modalCategory && !activePreviewId)) return
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      if (modalOpenRef.current) {
        closeModal()
      } else {
        dismissPreview()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [active, modalCategory, activePreviewId, closeModal, dismissPreview])

  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    if (active && modalCategory) {
      if (!el.open) {
        el.showModal()
      }
    } else if (el.open) {
      el.close()
    }
  }, [active, modalCategory])

  const cards = content.categories.map((cat) => (
    <button
      key={cat.id}
      type="button"
      className={activePreviewId === cat.id ? 'stack-card is-preview' : 'stack-card'}
      data-category={cat.id}
      aria-label={t(cat.title, lang)}
      aria-haspopup="dialog"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') handleMouseEnter(cat.id)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') handleMouseLeave()
      }}
      onFocus={(event) => {
        if (isFocusVisible(event.currentTarget)) {
          handleKeyboardFocus(cat.id)
        }
      }}
      onBlur={() => handleKeyboardBlur(cat.id)}
      onClick={(event) => {
        openModal(cat.id, event.currentTarget)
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
        onClose={finalizeModalClose}
        onKeyDown={(event) => {
          // Escape dismisses this detail view before the page-level Home shortcut.
          if (event.key !== 'Escape' || event.metaKey || event.ctrlKey || event.altKey) {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          closeModal()
        }}
      >
        {modalCategory && (
          <>
            <button
              className="stack-close"
              type="button"
              aria-label={t(STACK_COPY.close, lang)}
              onClick={closeModal}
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
