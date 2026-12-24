import { type RefObject, useEffectEvent, useLayoutEffect, useReducer, useRef } from 'react'
import { ROOM_REGISTRY, type RoomId } from '@/domain'
import { ROOM_EXIT_HOLD_MS } from '../roomMotion'
import type { FrameSchedulerHandle, WorldSimulation } from '@/engine'

const DELAY = { sameSide: 70, camera: 480, exit: ROOM_EXIT_HOLD_MS }

interface Navigation {
  room: RoomId | null
  settled: RoomId | null
  waiting: keyof typeof DELAY | null
}

type Action =
  | { type: 'navigate'; room: RoomId | null; compact: boolean; reduced: boolean }
  | { type: 'finish'; transition: Navigation }

function settled(room: RoomId | null): Navigation {
  return { room, settled: room, waiting: null }
}

function navigate(state: Navigation, action: Action): Navigation {
  if (action.type === 'finish') {
    // Identity also rejects stale completions when A → B → A revisits the same room.
    return action.transition === state ? settled(state.room) : state
  }

  const { room, compact, reduced } = action
  if (reduced) return settled(room)
  if (!room) return { room, settled: state.settled, waiting: 'exit' }

  const sameSide = state.room && (compact || ROOM_REGISTRY[state.room].side === ROOM_REGISTRY[room].side)
  return { room, settled: state.settled, waiting: sameSide ? 'sameSide' : 'camera' }
}

export interface TransitionOptions {
  readonly activeRoom: RoomId | null
  readonly sim: WorldSimulation
  readonly scheduler: FrameSchedulerHandle
  readonly roomRefs: RefObject<Partial<Record<RoomId, HTMLElement | null>>>
  readonly focusRoomHeading: (room: RoomId | null) => boolean
  readonly onClearPeek: () => void
}

export function useRoomTransition({
  activeRoom,
  compact,
  reducedMotion,
  sim,
  scheduler,
  roomRefs,
  focusRoomHeading,
  onClearPeek,
}: TransitionOptions & { compact: boolean; reducedMotion: boolean }) {
  const [state, dispatch] = useReducer(navigate, activeRoom, settled)
  const lastFocus = useRef<Navigation | null>(null)
  const clearPeek = useEffectEvent(onClearPeek)
  const focus = useEffectEvent(focusRoomHeading)

  // Reconcile before paint. Changes to orientation alone never restart a slide.
  if (activeRoom !== state.room) {
    dispatch({ type: 'navigate', room: activeRoom, compact, reduced: reducedMotion })
  } else if (state.waiting && reducedMotion) {
    dispatch({ type: 'finish', transition: state })
  }

  useLayoutEffect(() => {
    sim.setActiveRoom(activeRoom)
    if (!activeRoom) clearPeek()
    scheduler.wake()
  }, [activeRoom, sim, scheduler])

  useLayoutEffect(() => {
    const { room, waiting } = state
    if (waiting) {
      const finish = () => dispatch({ type: 'finish', transition: state })
      if (waiting === 'camera') {
        sim.setOnSettle(destination => {
          if (destination === room) finish()
        })
      }
      const timeout = window.setTimeout(finish, DELAY[waiting])
      return () => {
        window.clearTimeout(timeout)
        if (waiting === 'camera') sim.setOnSettle(undefined)
      }
    }

    if (!room || lastFocus.current === state) return undefined
    lastFocus.current = state
    const section = roomRefs.current[room]
    const current = document.activeElement
    if (!section || current === section || !section.contains(current)) focus(room)
    return undefined
  }, [state, sim, roomRefs])

  return state.settled
}
