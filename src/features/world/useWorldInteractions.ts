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

const LAUNCH_RIPPLE_MS = 560

export interface UseWorldInteractionsParams {
  readonly sim: WorldSimulation
  readonly scheduler: FrameSchedulerHandle
  readonly activeRoom: RoomId | null
  readonly reducedMotion: boolean
  readonly compact: boolean
  readonly basinWrapRef: RefObject<HTMLDivElement | null>
  readonly onSelectRoom: (room: RoomId) => void
}

export function useWorldInteractions({
  sim,
  scheduler,
  activeRoom,
  reducedMotion,
  compact,
  basinWrapRef,
  onSelectRoom,
}: UseWorldInteractionsParams) {
  const [hoveredRoom, setHoveredRoom] = useState<RoomId | null>(null)
  const [draggingId, setDraggingId] = useState<RoomId | null>(null)
  const [ripplingId, setRipplingId] = useState<RoomId | null>(null)
  const [dockPeek, setDockPeek] = useState<DockPeekState | null>(null)

  const activeRoomRef = useRef(activeRoom)
  const reducedRef = useRef(reducedMotion)
  const rippleTimerRef = useRef<number | null>(null)

  useEffect(() => {
    activeRoomRef.current = activeRoom
    reducedRef.current = reducedMotion
  }, [activeRoom, reducedMotion])

  useEffect(() => {
    return () => {
      if (rippleTimerRef.current !== null) {
        window.clearTimeout(rippleTimerRef.current)
      }
    }
  }, [])

  const clearPeek = useCallback(() => setDockPeek(null), [])

  const triggerLaunchRipple = useCallback((id: RoomId) => {
    if (reducedRef.current) return
    setRipplingId(null)
    if (rippleTimerRef.current !== null) window.clearTimeout(rippleTimerRef.current)
    window.requestAnimationFrame(() => {
      setRipplingId(id)
      rippleTimerRef.current = window.setTimeout(() => setRipplingId(null), LAUNCH_RIPPLE_MS)
    })
  }, [])

  const onBasinPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      sim.pointerMoveBasin(event.clientX, event.clientY)
      scheduler.wake()
    },
    [sim, scheduler],
  )

  const onBasinPointerLeave = useCallback(() => {
    sim.pointerLeaveBasin()
    setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
  }, [sim])

  const onToyPointerDown = useCallback(
    (id: RoomId, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return
      if (activeRoomRef.current !== null) {
        setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
        return
      }
      const rect = readBasinViewportRect(basinWrapRef.current)
      if (!rect) return
      event.currentTarget.setPointerCapture(event.pointerId)
      if (
        sim.pointerDownToy(
          id,
          event.pointerId,
          event.clientX,
          event.clientY,
          event.timeStamp,
          rect,
        )
      ) {
        setDraggingId(id)
        scheduler.wake()
      }
    },
    [sim, scheduler, basinWrapRef],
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
        if (event.type === 'pointerup' && event.button === 0) {
          setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
          onSelectRoom(id)
        }
        return
      }

      const result = sim.pointerUpToy(
        id,
        event.pointerId,
        event.type === 'pointercancel',
      )
      if (result.kind === 'noop') return
      setDraggingId(null)
      scheduler.wake()
      if (result.kind === 'click') {
        triggerLaunchRipple(id)
        onSelectRoom(id)
      }
    },
    [sim, scheduler, onSelectRoom, triggerLaunchRipple],
  )

  const onToyActivateKey = useCallback(
    (id: RoomId) => {
      if (!activeRoomRef.current) triggerLaunchRipple(id)
      onSelectRoom(id)
    },
    [onSelectRoom, triggerLaunchRipple],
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
    ripplingId,
    dockPeek,
    clearPeek,
    onBasinPointerMove,
    onBasinPointerLeave,
    onToyPointerDown,
    onToyPointerMove,
    onToyPointerUp,
    onToyActivateKey,
    onToyHoverStart,
    onToyHoverEnd,
    onToyFocusChange,
    onDoubleClickBasin,
  }
}
