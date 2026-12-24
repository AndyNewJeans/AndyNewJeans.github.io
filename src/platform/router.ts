import { useCallback, useEffect, useState } from 'react'
import { isRoomId, type RoomId } from '@/domain'

export function parseRoomFromHash(hash: string): RoomId | null {
  const candidate = hash.replace(/^#/, '')
  // Bookmarks from the previous portfolio still open the corresponding room.
  if (candidate === 'ai-rag') return 'agents'
  if (candidate === 'order-flow') return 'operations'
  if (candidate === 'analytics') return 'telemetry'
  return isRoomId(candidate) ? candidate : null
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true
  }
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true
  }
  return (
    target.closest(
      '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
    ) !== null
  )
}

export interface RoomRouterState {
  readonly activeRoom: RoomId | null
  readonly selectRoom: (room: RoomId) => void
  readonly goHome: () => void
  readonly navigateRoom: (next: RoomId | null) => void
}

export function useRoomRouter(): RoomRouterState {
  const [activeRoom, setActiveRoom] = useState<RoomId | null>(() =>
    typeof window !== 'undefined' ? parseRoomFromHash(window.location.hash) : null,
  )

  const navigateRoom = useCallback((next: RoomId | null) => {
    setActiveRoom(next)
    if (typeof window === 'undefined') return

    const targetHash = next ? `#${next}` : ''
    if (window.location.hash === targetHash) return

    const targetUrl = `${window.location.pathname}${window.location.search}${targetHash}`
    try {
      window.history.pushState({ room: next }, '', targetUrl)
    } catch {
      window.location.hash = targetHash
    }
  }, [])

  const selectRoom = useCallback(
    (room: RoomId) => {
      navigateRoom(room)
    },
    [navigateRoom],
  )

  const goHome = useCallback(() => {
    navigateRoom(null)
  }, [navigateRoom])

  useEffect(() => {
    const syncFromLocation = () => {
      const room = parseRoomFromHash(window.location.hash)
      setActiveRoom(room)
      if (room && window.location.hash !== '#' + room) {
        try {
          window.history.replaceState({ ...window.history.state, room }, '', '#' + room)
        } catch {
          // The original bookmark still resolves when history writes are blocked.
        }
      }
    }

    syncFromLocation()
    window.addEventListener('popstate', syncFromLocation)
    window.addEventListener('hashchange', syncFromLocation)
    return () => {
      window.removeEventListener('popstate', syncFromLocation)
      window.removeEventListener('hashchange', syncFromLocation)
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.key !== 'Escape' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableTarget(event.target)
      ) {
        return
      }
      if (activeRoom !== null) {
        navigateRoom(null)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeRoom, navigateRoom])

  return {
    activeRoom,
    selectRoom,
    goHome,
    navigateRoom,
  }
}
