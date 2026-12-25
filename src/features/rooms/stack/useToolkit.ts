import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, type ButtonHTMLAttributes } from 'react'
import type { StackCategoryId } from '@/domain'
import { useMediaQuery } from '@/platform'
import { useRoomDialog } from '../useRoomDialog'

const PREVIEW_MEDIA_QUERY = '(min-width: 701px)'
const HOVER_OPEN_DELAY_MS = 90
const HOVER_CLOSE_DELAY_MS = 100

type Interaction =
  | { mode: 'idle' }
  | { mode: 'hover' | 'focus'; id: StackCategoryId }
  | { mode: 'modal'; id: StackCategoryId; trigger: HTMLButtonElement }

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
  const modal = state.mode === 'modal' ? state : null
  const dialog = useRoomDialog(modal?.trigger ?? null, () => dispatch(idle))
  const preview = state.mode === 'focus' || state.mode === 'hover'
  const activePreviewId = preview ? state.id : null

  const { schedule, cancel } = useMousePreview(state.mode, canPreview, dispatch)

  const allowed = state.mode === 'modal' ? active : canPreview
  if (!allowed && state.mode !== 'idle') dispatch(idle)

  useEffect(() => {
    if (!active || !preview) return
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.metaKey || event.ctrlKey || event.altKey) return
      event.preventDefault()
      event.stopPropagation()
      cancel()
      dispatch(idle)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [active, preview, cancel])

  function bindCard(id: StackCategoryId): ButtonHTMLAttributes<HTMLButtonElement> {
    return {
      onPointerEnter(event) {
        if (event.pointerType === 'mouse') schedule(id, true)
      },
      onPointerLeave(event) {
        if (event.pointerType === 'mouse') schedule(id, false)
      },
      onFocus(event) {
        if (!canPreview || !event.currentTarget.matches(':focus-visible')) return
        dispatch({ mode: 'focus', id })
      },
      onBlur: () => dispatch({ mode: 'leave', source: 'focus', id }),
      onClick(event) {
        if (!active) return
        dispatch({ mode: 'modal', id, trigger: event.currentTarget })
      },
    }
  }

  return { activePreviewId, modalId: modal?.id, bindCard, dialog }
}
