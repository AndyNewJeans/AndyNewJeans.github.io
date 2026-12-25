import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, type ButtonHTMLAttributes } from 'react'
import type { StackCategoryId } from '@/domain'
import { useMediaQuery } from '@/platform'

const PREVIEW_MEDIA_QUERY = '(min-width: 701px)'
const HOVER_OPEN_DELAY_MS = 90
const HOVER_CLOSE_DELAY_MS = 100

type Interaction =
  | { mode: 'idle' }
  | { mode: 'hover' | 'focus' | 'modal'; id: StackCategoryId }

type Action = Interaction | { mode: 'leave'; source: 'hover' | 'focus'; id: StackCategoryId }

const idle: Interaction = { mode: 'idle' }

// A dialog owns the interaction until dismissed. Mouse movement cannot
// take a keyboard preview away, including a delayed pointer leave.
function interact(state: Interaction, next: Action): Interaction {
  if (next.mode === 'idle') return idle
  if (state.mode === 'modal') return state
  if (state.mode === 'focus' && next.mode === 'hover') return state
  if (next.mode === 'leave') return state.mode === next.source && state.id === next.id ? idle : state
  return next
}

// Leaving the room, switching to touch layout, focusing a card or opening
// the dialog cancels any pending mouse preview before it can take over.
function useMousePreview(mode: Interaction['mode'], canPreview: boolean, dispatch: (action: Action) => void) {
  const enabled = canPreview && (mode === 'idle' || mode === 'hover')
  const timer = useRef<number | undefined>(undefined)
  const cancel = useCallback(() => window.clearTimeout(timer.current), [])

  useLayoutEffect(() => enabled ? cancel : undefined, [enabled, cancel])

  function schedule(id: StackCategoryId, entering: boolean) {
    if (!enabled) return
    cancel()
    timer.current = window.setTimeout(
      () => dispatch(entering ? { mode: 'hover', id } : { mode: 'leave', source: 'hover', id }),
      entering ? HOVER_OPEN_DELAY_MS : HOVER_CLOSE_DELAY_MS,
    )
  }

  return { schedule, cancel }
}

export function useToolkit(active: boolean) {
  const canPreview = useMediaQuery(active ? PREVIEW_MEDIA_QUERY : null)
  const [state, dispatch] = useReducer(interact, idle)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const restoringFocus = useRef(false)
  const preview = state.mode === 'focus' || state.mode === 'hover'
  const activePreviewId = preview ? state.id : null
  const modalId = state.mode === 'modal' ? state.id : null

  const { schedule, cancel } = useMousePreview(state.mode, canPreview, dispatch)

  const allowed = state.mode === 'modal' ? active : canPreview
  if (!allowed && state.mode !== 'idle') dispatch(idle)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (modalId) {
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
  }, [active, modalId])

  useEffect(() => {
    if (!active || state.mode === 'idle') return
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.metaKey || event.ctrlKey || event.altKey) return
      event.preventDefault()
      event.stopPropagation()
      cancel()
      dispatch(idle)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [active, state.mode, cancel])

  function bindCard(id: StackCategoryId): ButtonHTMLAttributes<HTMLButtonElement> {
    return {
      onPointerEnter(event) {
        if (event.pointerType === 'mouse') schedule(id, true)
      },
      onPointerLeave(event) {
        if (event.pointerType === 'mouse') schedule(id, false)
      },
      onFocus(event) {
        if (!canPreview || restoringFocus.current || !event.currentTarget.matches(':focus-visible')) return
        dispatch({ mode: 'focus', id })
      },
      onBlur: () => dispatch({ mode: 'leave', source: 'focus', id }),
      onClick(event) {
        if (!active) return
        trigger.current = event.currentTarget
        dispatch({ mode: 'modal', id })
      },
    }
  }

  return { activePreviewId, modalId, dialogRef, bindCard, dismiss: () => dispatch(idle) }
}
