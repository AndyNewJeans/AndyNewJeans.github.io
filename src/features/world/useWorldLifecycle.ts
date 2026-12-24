import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ROOM_REGISTRY, type RoomId, type RoomSide } from '@/domain'
import {
  BASIN_RADIUS_PX,
  isCompactViewport,
  type FrameSchedulerHandle,
  type WorldSimulation,
} from '@/engine'
import { applyWorldFrame, applyWorldLayout } from './worldDom'

const SAME_SIDE_SETTLE_MS = 70
const CROSS_SIDE_SETTLE_CAP_MS = 480
const EXIT_SETTLE_HOLD_MS = 400

interface RoomTransition {
  readonly token: number
  readonly targetRoom: RoomId | null
  readonly awaitCameraSettle: boolean
  timerId: number | null
  committed: boolean
  cancelled: boolean
}

export interface ViewportSnapshot {
  readonly w: number
  readonly h: number
  readonly compact: boolean
  readonly basinRadius: number
}

export function readInitialViewport(): ViewportSnapshot {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280
  const h = typeof window !== 'undefined' ? window.innerHeight : 800
  return {
    w,
    h,
    compact: isCompactViewport(w),
    basinRadius: BASIN_RADIUS_PX,
  }
}

export function readInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function getEffectiveSide(room: RoomId, compact: boolean): RoomSide {
  return compact ? 'top' : ROOM_REGISTRY[room].side
}

export interface UseWorldLifecycleParams {
  readonly sim: WorldSimulation
  readonly scheduler: FrameSchedulerHandle
  readonly activeRoom: RoomId | null
  readonly viewportRef: RefObject<HTMLElement | null>
  readonly worldRef: RefObject<HTMLDivElement | null>
  readonly basinWrapRef: RefObject<HTMLDivElement | null>
  readonly headlineRef: RefObject<HTMLDivElement | null>
  readonly roomRefs: RefObject<Partial<Record<RoomId, HTMLElement | null>>>
  readonly itemRefs: RefObject<Partial<Record<RoomId, HTMLDivElement | null>>>
  readonly lensRefs: RefObject<Partial<Record<RoomId, HTMLButtonElement | null>>>
  readonly syncBasinRect: () => void
  readonly focusRoomHeading: (room: RoomId | null) => boolean
  readonly onClearPeek: () => void
}

export function useWorldLifecycle({
  sim,
  scheduler,
  activeRoom,
  viewportRef,
  worldRef,
  basinWrapRef,
  headlineRef,
  roomRefs,
  itemRefs,
  lensRefs,
  syncBasinRect,
  focusRoomHeading,
  onClearPeek,
}: UseWorldLifecycleParams) {
  const [viewport, setViewport] = useState<ViewportSnapshot>(readInitialViewport)
  const [reducedMotion, setReducedMotion] = useState<boolean>(readInitialReducedMotion)
  const [settledRoom, setSettledRoom] = useState<RoomId | null>(null)

  const reducedMotionRef = useRef(reducedMotion)
  const prevCamSettledRef = useRef(true)
  const transitionTokenRef = useRef(0)
  const activeTransitionRef = useRef<RoomTransition | null>(null)
  const lastRouteRef = useRef<RoomId | null | undefined>(undefined)
  const committedRoomRef = useRef<RoomId | null | undefined>(undefined)

  const cancelActiveTransition = useCallback(() => {
    const current = activeTransitionRef.current
    if (!current) return
    current.cancelled = true
    if (current.timerId !== null) {
      window.clearTimeout(current.timerId)
      current.timerId = null
    }
    activeTransitionRef.current = null
  }, [])

  const commitTransition = useCallback(
    (transition: RoomTransition) => {
      if (
        transition.cancelled ||
        transition.committed ||
        activeTransitionRef.current !== transition ||
        transition.token !== transitionTokenRef.current
      ) {
        return
      }
      transition.committed = true
      if (transition.timerId !== null) {
        window.clearTimeout(transition.timerId)
        transition.timerId = null
      }
      activeTransitionRef.current = null

      const destination = transition.targetRoom
      committedRoomRef.current = destination
      setSettledRoom(destination)

      if (destination !== null) {
        const roomEl = roomRefs.current[destination]
        const activeEl = typeof document !== 'undefined' ? document.activeElement : null
        const alreadyInsideDestination = Boolean(
          roomEl && activeEl && roomEl.contains(activeEl) && activeEl !== roomEl,
        )
        if (!alreadyInsideDestination) {
          focusRoomHeading(destination)
        }
      }
    },
    [focusRoomHeading, roomRefs],
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      reducedMotionRef.current = media.matches
      setReducedMotion(media.matches)
      sim.setReducedMotion(media.matches)
      scheduler.setReducedMotion(media.matches)
      if (media.matches && activeTransitionRef.current) {
        commitTransition(activeTransitionRef.current)
      }
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [sim, scheduler, commitTransition])

  useLayoutEffect(() => {
    const syncLayout = () => {
      const el = viewportRef.current
      const w = el && el.clientWidth > 0 ? el.clientWidth : window.innerWidth
      const h = el && el.clientHeight > 0 ? el.clientHeight : window.innerHeight
      onClearPeek()
      const m = sim.resize(w, h)
      setViewport((prev) =>
        prev.w === m.w &&
        prev.h === m.h &&
        prev.compact === m.compact &&
        prev.basinRadius === m.basinRadius
          ? prev
          : { w: m.w, h: m.h, compact: m.compact, basinRadius: m.basinRadius },
      )
      applyWorldLayout(m, basinWrapRef.current, roomRefs.current)
      applyWorldFrame(
        sim,
        {
          world: worldRef.current,
          headline: headlineRef.current,
          items: itemRefs.current,
          lenses: lensRefs.current,
        },
        true,
      )
      syncBasinRect()
      scheduler.wake()
    }

    syncLayout()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncLayout) : null
    if (ro && viewportRef.current) ro.observe(viewportRef.current)
    window.addEventListener('resize', syncLayout)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', syncLayout)
    }
  }, [
    sim,
    scheduler,
    viewportRef,
    worldRef,
    basinWrapRef,
    headlineRef,
    roomRefs,
    itemRefs,
    lensRefs,
    syncBasinRect,
    onClearPeek,
  ])

  useEffect(() => {
    sim.setOnSettle((room) => {
      const current = activeTransitionRef.current
      if (!current || !current.awaitCameraSettle || current.targetRoom !== room) {
        return
      }
      commitTransition(current)
    })

    const unregisterPhysics = scheduler.register({
      id: 'world:physics',
      phase: 'physics',
      tick: (ctx) => sim.step(ctx.dt, ctx.elapsed),
    })

    const unregisterDom = scheduler.register({
      id: 'world:dom',
      phase: 'dom',
      tick() {
        applyWorldFrame(sim, {
          world: worldRef.current,
          headline: headlineRef.current,
          items: itemRefs.current,
          lenses: lensRefs.current,
        })

        const camSettled = sim.getCamera().settled
        if (camSettled && !prevCamSettledRef.current) syncBasinRect()
        prevCamSettledRef.current = camSettled

        return false
      },
    })

    return () => {
      sim.setOnSettle(undefined)
      unregisterPhysics()
      unregisterDom()
    }
  }, [sim, scheduler, worldRef, headlineRef, itemRefs, lensRefs, syncBasinRect, commitTransition])

  useEffect(() => {
    const prevRoom = lastRouteRef.current
    if (prevRoom === activeRoom && committedRoomRef.current === activeRoom) {
      return
    }
    cancelActiveTransition()
    lastRouteRef.current = activeRoom

    sim.setActiveRoom(activeRoom)
    if (!activeRoom) onClearPeek()
    scheduler.wake()

    // Initial mount: Home is already settled; deep link commits once with zero spurious timers.
    if (prevRoom === undefined) {
      if (activeRoom === null) {
        committedRoomRef.current = null
        return
      }
      const transition: RoomTransition = {
        token: ++transitionTokenRef.current,
        targetRoom: activeRoom,
        awaitCameraSettle: false,
        timerId: null,
        committed: false,
        cancelled: false,
      }
      activeTransitionRef.current = transition
      commitTransition(transition)
      return cancelActiveTransition
    }

    const token = ++transitionTokenRef.current
    const isReduced = reducedMotionRef.current

    // Returning Home: hold outgoing settled state while the room slides out.
    if (activeRoom === null) {
      const transition: RoomTransition = {
        token,
        targetRoom: null,
        awaitCameraSettle: false,
        timerId: null,
        committed: false,
        cancelled: false,
      }
      activeTransitionRef.current = transition
      if (isReduced) {
        commitTransition(transition)
      } else {
        transition.timerId = window.setTimeout(
          () => commitTransition(transition),
          EXIT_SETTLE_HOLD_MS,
        )
      }
      return cancelActiveTransition
    }

    // Navigating into a room (from Home or another room).
    if (isReduced) {
      const transition: RoomTransition = {
        token,
        targetRoom: activeRoom,
        awaitCameraSettle: false,
        timerId: null,
        committed: false,
        cancelled: false,
      }
      activeTransitionRef.current = transition
      commitTransition(transition)
      return cancelActiveTransition
    }

    const compact = sim.getMetrics().compact
    const prevSide = prevRoom !== null ? getEffectiveSide(prevRoom, compact) : null
    const nextSide = getEffectiveSide(activeRoom, compact)
    const sameSide = prevSide !== null && prevSide === nextSide

    const transition: RoomTransition = {
      token,
      targetRoom: activeRoom,
      awaitCameraSettle: !sameSide,
      timerId: null,
      committed: false,
      cancelled: false,
    }
    activeTransitionRef.current = transition
    transition.timerId = window.setTimeout(
      () => commitTransition(transition),
      sameSide ? SAME_SIDE_SETTLE_MS : CROSS_SIDE_SETTLE_CAP_MS,
    )

    return cancelActiveTransition
  }, [activeRoom, sim, scheduler, onClearPeek, cancelActiveTransition, commitTransition])

  return { viewport, reducedMotion, settledRoom }
}
