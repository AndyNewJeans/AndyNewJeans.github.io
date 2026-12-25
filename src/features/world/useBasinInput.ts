import { useCallback, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes } from 'react'
import { ROOM_REGISTRY, type RoomId } from '@/domain'
import { computePeekPosition, type LayoutMetrics, type PeekPosition } from '@/engine'
import type { World } from './types'

export interface DockPeekState extends PeekPosition {
  readonly id: RoomId
  readonly visible: boolean
}

interface Press {
  readonly id: RoomId
  readonly pointerId: number
  readonly room: RoomId | null
  readonly release: (lost: boolean) => void
}

function capture(button: HTMLButtonElement, pointerId: number, hold: boolean) {
  try {
    if (hold) button.setPointerCapture?.(pointerId)
    else button.releasePointerCapture?.(pointerId)
  } catch {
    // The browser can drop a pointer before we receive its terminal event.
  }
}

export function useBasinInput(
  { sim, scheduler, dom }: World,
  viewport: LayoutMetrics,
  activeRoom: RoomId | null,
  selectRoom: (id: RoomId) => void,
) {
  const press = useRef<Press | null>(null)
  const [dragging, setDragging] = useState<RoomId | null>(null)
  const [hovered, setHovered] = useState<RoomId | null>(null)
  const [peek, setPeek] = useState<DockPeekState | null>(null)

  // Pointer capture, native listeners and the simulation always end together.
  const finish = useCallback((reason: 'up' | 'cancel' | 'lost' | 'dispose') => {
    const current = press.current
    if (!current) return false
    press.current = null
    current.release(reason === 'lost')
    if (current.room) return reason === 'up'

    const { id, pointerId } = current
    const activate = reason === 'up' && sim.pointerUp(id, pointerId).kind === 'click'
    if (reason !== 'up') sim.cancelDrag(id, pointerId)
    if (reason !== 'dispose') {
      setDragging(null)
      scheduler.wake()
    }
    return activate
  }, [sim, scheduler])

  // A preview is positioned in the viewport where it opened. Never reuse
  // it on a new route or after rotation, even if the pointer hasn't moved.
  const [surface, setSurface] = useState({ activeRoom, viewport })
  if (surface.activeRoom !== activeRoom || surface.viewport !== viewport) {
    setSurface({ activeRoom, viewport })
    setPeek(null)
    setHovered(null)
    if (surface.activeRoom !== activeRoom) setDragging(null)
  }

  useLayoutEffect(() => () => {
    if (press.current?.room === activeRoom) finish('dispose')
  }, [activeRoom, finish])

  function hidePeek() {
    setPeek(prev => prev?.visible ? { ...prev, visible: false } : prev)
  }

  function hover(id: RoomId, target: HTMLButtonElement) {
    setHovered(id)
    if (!activeRoom || activeRoom === id || viewport.compact) return
    const basin = dom.basin.current!.getBoundingClientRect()
    const button = target.getBoundingClientRect()
    const position = computePeekPosition({
      activeSide: ROOM_REGISTRY[activeRoom].side,
      viewportW: viewport.w,
      viewportH: viewport.h,
      x: button.left + button.width / 2,
      y: button.top + button.height / 2,
      basinLeft: basin.left,
      basinRight: basin.right,
      basinTop: basin.top,
      basinBottom: basin.bottom,
    })
    setPeek({ id, visible: true, ...position })
  }

  function bind(id: RoomId): ButtonHTMLAttributes<HTMLButtonElement> {
    const matches = (pointerId: number) => press.current?.id === id && press.current.pointerId === pointerId
    return {
      onPointerDown(event) {
        if (press.current || event.button !== 0) return
        const { pointerId, clientX, clientY, currentTarget } = event
        const drag = activeRoom === null
        if (drag && !sim.pointerDown(id, pointerId, clientX, clientY)) return

        // A dock button navigates only on a matching release. Never capture
        // there, so sliding off a button cancels the press.
        const outside = (e: PointerEvent) => {
          if (matches(e.pointerId)) finish('cancel')
        }
        const controller = new AbortController()
        const { signal } = controller
        window.addEventListener('pointerup', outside, { signal })
        window.addEventListener('pointercancel', outside, { signal })
        window.addEventListener('blur', () => finish('cancel'), { signal })
        press.current = {
          id, pointerId, room: activeRoom,
          release(lost) {
            controller.abort()
            if (drag && !lost) capture(currentTarget, pointerId, false)
          },
        }
        if (drag) {
          capture(currentTarget, pointerId, true)
          setDragging(id)
          scheduler.wake()
        } else hidePeek()
      },
      onPointerMove({ pointerId, clientX, clientY }) {
        if (sim.pointerMove(id, pointerId, clientX, clientY)) scheduler.wake()
      },
      onPointerUp({ pointerId, button }) {
        if (!matches(pointerId)) return
        if (finish(button === 0 ? 'up' : 'cancel')) selectRoom(id)
      },
      onPointerCancel({ pointerId }) {
        if (matches(pointerId)) finish('cancel')
      },
      onLostPointerCapture({ pointerId }) {
        if (matches(pointerId)) finish('lost')
      },
      onKeyDown(event) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        selectRoom(id)
      },
      // Assistive technology can activate a button without a pointer.
      onClick(event) {
        if (event.detail === 0) selectRoom(id)
      },
      onMouseEnter: event => hover(id, event.currentTarget),
      onMouseLeave() {
        setHovered(null)
        hidePeek()
      },
      onFocus: () => setHovered(id),
      onBlur: () => setHovered(null),
    }
  }

  return { hovered, dragging, peek, bind, hidePeek }
}
