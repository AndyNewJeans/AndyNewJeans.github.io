import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import type { RoomId } from '@/domain'
import type { FrameSchedulerHandle, WorldSimulation } from '@/engine'
import type { DockPeekState } from './types'
import { readBasinViewportRect } from './worldDom'

interface DockedPress {
  readonly id: RoomId
  readonly pointerId: number
}

interface ActiveCapture {
  readonly id: RoomId
  readonly pointerId: number
  readonly target: HTMLButtonElement
}

function trySetPointerCapture(target: HTMLButtonElement, pointerId: number): void {
  if (typeof target.setPointerCapture !== 'function') return
  try {
    target.setPointerCapture(pointerId)
  } catch {
    // Ignore synthetic or already-ended pointers that cannot be captured.
  }
}

function tryReleasePointerCapture(target: HTMLButtonElement, pointerId: number): void {
  if (typeof target.releasePointerCapture !== 'function') return
  try {
    target.releasePointerCapture(pointerId)
  } catch {
    // Ignore if capture was already released or the target was detached.
  }
}

export interface UseWorldInteractionsParams {
  readonly sim: WorldSimulation
  readonly scheduler: FrameSchedulerHandle
  readonly activeRoom: RoomId | null
  readonly compact: boolean
  readonly basinWrapRef: RefObject<HTMLDivElement | null>
  readonly onSelectRoom: (room: RoomId) => void
}

export function useWorldInteractions({
  sim,
  scheduler,
  activeRoom,
  compact,
  basinWrapRef,
  onSelectRoom,
}: UseWorldInteractionsParams) {
  const [hoveredRoom, setHoveredRoom] = useState<RoomId | null>(null)
  const [draggingId, setDraggingId] = useState<RoomId | null>(() => sim.getDraggingId())
  const [trackedRoom, setTrackedRoom] = useState<RoomId | null>(activeRoom)
  const [dockPeek, setDockPeek] = useState<DockPeekState | null>(null)

  if (trackedRoom !== activeRoom) {
    setTrackedRoom(activeRoom)
    if (draggingId !== null) {
      setDraggingId(null)
    }
  }

  const activeRoomRef = useRef(activeRoom)
  const mountedRef = useRef(true)
  const dockedPressRef = useRef<DockedPress | null>(null)
  const cleanupDockedListenersRef = useRef<(() => void) | null>(null)
  const activeCaptureRef = useRef<ActiveCapture | null>(null)

  const clearDockedPress = useCallback((id?: RoomId, pointerId?: number): boolean => {
    const press = dockedPressRef.current
    if (!press) return false
    if (id !== undefined && press.id !== id) return false
    if (pointerId !== undefined && press.pointerId !== pointerId) return false
    dockedPressRef.current = null
    cleanupDockedListenersRef.current?.()
    cleanupDockedListenersRef.current = null
    return true
  }, [])

  const releaseCapturedPointer = useCallback(
    (id?: RoomId, pointerId?: number, callRelease = true) => {
      const capture = activeCaptureRef.current
      if (!capture) return
      if (id !== undefined && capture.id !== id) return
      if (pointerId !== undefined && capture.pointerId !== pointerId) return
      activeCaptureRef.current = null
      if (callRelease) {
        tryReleasePointerCapture(capture.target, capture.pointerId)
      }
    },
    [],
  )

  const cancelSession = useCallback(
    (id?: RoomId, pointerId?: number, releaseCapture = true): boolean => {
      const clearedDocked = clearDockedPress(id, pointerId)
      const cancelledDrag = sim.cancelDrag(id, pointerId)
      releaseCapturedPointer(id, pointerId, releaseCapture)

      if (cancelledDrag && mountedRef.current) {
        scheduler.wake()
      }

      return cancelledDrag || clearedDocked
    },
    [sim, scheduler, clearDockedPress, releaseCapturedPointer],
  )

  const cancelInteraction = useCallback(
    (id?: RoomId, pointerId?: number, releaseCapture = true): boolean => {
      const cancelled = cancelSession(id, pointerId, releaseCapture)
      if (mountedRef.current) {
        setDraggingId(sim.getDraggingId())
      }
      return cancelled
    },
    [sim, cancelSession],
  )

  useEffect(() => {
    activeRoomRef.current = activeRoom
    cancelSession()
  }, [activeRoom, cancelSession])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      cancelSession()
    }
  }, [cancelSession])

  const clearPeek = useCallback(() => setDockPeek(null), [])

  const onBasinPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!event.isPrimary) return
      if (sim.pointerMoveBasin(event.clientX, event.clientY)) {
        scheduler.wake()
      }
    },
    [sim, scheduler],
  )

  const onBasinPointerLeave = useCallback(() => {
    if (sim.pointerLeaveBasin()) {
      scheduler.wake()
    }
    setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
  }, [sim, scheduler])

  const onToyPointerDown = useCallback(
    (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return
      if (activeRoomRef.current !== null) {
        if (dockedPressRef.current !== null) return
        setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
        dockedPressRef.current = { id, pointerId: event.pointerId }
        const onWindowPointerEnd = (winEvent: PointerEvent) => {
          if (winEvent.pointerId !== event.pointerId) return
          clearDockedPress(undefined, winEvent.pointerId)
        }
        window.addEventListener('pointerup', onWindowPointerEnd)
        window.addEventListener('pointercancel', onWindowPointerEnd)
        cleanupDockedListenersRef.current = () => {
          window.removeEventListener('pointerup', onWindowPointerEnd)
          window.removeEventListener('pointercancel', onWindowPointerEnd)
        }
        return
      }

      const rect = readBasinViewportRect(basinWrapRef.current)
      if (!rect) return
      const accepted = sim.pointerDownToy(
        id,
        event.pointerId,
        event.clientX,
        event.clientY,
        event.timeStamp,
        rect,
      )
      if (!accepted) return

      const target = event.currentTarget
      activeCaptureRef.current = { id, pointerId: event.pointerId, target }
      trySetPointerCapture(target, event.pointerId)
      setDraggingId(sim.getDraggingId())
      scheduler.wake()
    },
    [sim, scheduler, basinWrapRef, clearDockedPress],
  )

  const onToyPointerMove = useCallback(
    (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (
        sim.pointerMoveToy(
          id,
          event.pointerId,
          event.clientX,
          event.clientY,
          event.timeStamp,
        )
      ) {
        scheduler.wake()
      }
    },
    [sim, scheduler],
  )

  const onToyPointerUp = useCallback(
    (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (activeRoomRef.current !== null) {
        const matched = clearDockedPress(id, event.pointerId)
        if (!matched) {
          clearDockedPress(undefined, event.pointerId)
          return
        }
        if (event.button === 0) {
          setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
          onSelectRoom(id)
        }
        return
      }

      const result = sim.pointerUpToy(
        id,
        event.pointerId,
        false,
        event.timeStamp,
      )
      if (result.kind === 'noop') return
      releaseCapturedPointer(id, event.pointerId, true)
      setDraggingId(sim.getDraggingId())
      scheduler.wake()
      if (result.kind === 'click') {
        onSelectRoom(id)
      }
    },
    [sim, scheduler, onSelectRoom, clearDockedPress, releaseCapturedPointer],
  )

  const onToyPointerCancel = useCallback(
    (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => {
      cancelInteraction(id, event.pointerId, true)
    },
    [cancelInteraction],
  )

  const onToyLostPointerCapture = useCallback(
    (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => {
      cancelInteraction(id, event.pointerId, false)
    },
    [cancelInteraction],
  )

  const onToyHoverStart = useCallback(
    (id: RoomId, target: HTMLButtonElement) => {
      setHoveredRoom(id)
      if (activeRoomRef.current && activeRoomRef.current !== id && !compact) {
        const rect = target.getBoundingClientRect()
        const basinRect = basinWrapRef.current?.getBoundingClientRect()
        setDockPeek({
          id,
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          basinLeft: basinRect?.left ?? rect.left - 32,
          basinRight: basinRect?.right ?? rect.right + 32,
          basinTop: basinRect?.top ?? rect.top - 24,
          basinBottom: basinRect?.bottom ?? rect.bottom + 24,
          visible: true,
        })
      }
    },
    [compact, basinWrapRef],
  )

  const onToyHoverEnd = useCallback((id: RoomId) => {
    setHoveredRoom((prev) => (prev === id ? null : prev))
    setDockPeek((prev) => (prev && prev.id === id ? { ...prev, visible: false } : prev))
  }, [])

  const onToyFocusChange = useCallback((id: RoomId, focused: boolean) => {
    setHoveredRoom((prev) => (focused ? id : prev === id ? null : prev))
  }, [])

  const onDoubleClickBasin = useCallback(() => {
    sim.triggerReturnHome()
    scheduler.wake()
  }, [sim, scheduler])

  return {
    hoveredRoom,
    draggingId,
    dockPeek,
    clearPeek,
    onBasinPointerMove,
    onBasinPointerLeave,
    onToyPointerDown,
    onToyPointerMove,
    onToyPointerUp,
    onToyPointerCancel,
    onToyLostPointerCapture,
    onToyActivateKey: onSelectRoom,
    onToyHoverStart,
    onToyHoverEnd,
    onToyFocusChange,
    onDoubleClickBasin,
  }
}
