import { useEffect, useRef, useState, type RefObject } from 'react'
import { ROOM_REGISTRY, type RoomId, type RoomSide } from '@/domain'
import {
  COMPACT_BREAKPOINT_PX,
  type FrameSchedulerHandle,
  type WorldSimulation,
} from '@/engine'
import {
  applyWorldFrame,
  applyWorldLayout,
  defaultMeasureGlassHost,
  measureAllToyLenses,
} from './worldDom'

const SAME_SIDE_SETTLE_MS = 70
const CROSS_SIDE_SETTLE_CAP_MS = 480
const EXIT_SETTLE_HOLD_MS = 400

export interface ViewportSnapshot {
  readonly w: number
  readonly h: number
  readonly compact: boolean
}

export function readInitialViewport(): ViewportSnapshot {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280
  const h = typeof window !== 'undefined' ? window.innerHeight : 800
  return { w, h, compact: w < COMPACT_BREAKPOINT_PX }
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
  readonly onMeasureGlassHost: ((el: HTMLElement) => void) | undefined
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
  onMeasureGlassHost,
  syncBasinRect,
  focusRoomHeading,
  onClearPeek,
}: UseWorldLifecycleParams) {
  const [viewport, setViewport] = useState<ViewportSnapshot>(readInitialViewport)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [settledRoom, setSettledRoom] = useState<RoomId | null>(activeRoom)
  const [dockSettledRoom, setDockSettledRoom] = useState<RoomId | null>(activeRoom)

  const prevRoomSideRef = useRef<RoomSide | null>(
    activeRoom ? ROOM_REGISTRY[activeRoom].side : null,
  )
  const prevCamSettledRef = useRef(true)
  const prevDockSettledRoomRef = useRef<RoomId | null>(activeRoom)
  const settleCommitRef = useRef<((room: RoomId) => void) | null>(null)
  const measureHostRef = useRef(onMeasureGlassHost ?? defaultMeasureGlassHost)

  useEffect(() => {
    measureHostRef.current = onMeasureGlassHost ?? defaultMeasureGlassHost
  }, [onMeasureGlassHost])

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      setReducedMotion(media.matches)
      sim.setReducedMotion(media.matches)
      scheduler.setReducedMotion(media.matches)
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [sim, scheduler])

  useEffect(() => {
    const syncLayout = () => {
      const el = viewportRef.current
      const w = el && el.clientWidth > 0 ? el.clientWidth : window.innerWidth
      const h = el && el.clientHeight > 0 ? el.clientHeight : window.innerHeight
      const compact = w < COMPACT_BREAKPOINT_PX
      setViewport((prev) =>
        prev.w === w && prev.h === h && prev.compact === compact ? prev : { w, h, compact },
      )
      onClearPeek()
      const m = sim.resize(w, h)
      applyWorldLayout(m, basinWrapRef.current, roomRefs.current)
      applyWorldFrame(
        sim,
        {
          world: worldRef.current,
          headline: headlineRef.current,
          items: itemRefs.current,
          lenses: lensRefs.current,
        },
        measureHostRef.current,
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
    sim.setOnSettle((room) => settleCommitRef.current?.(room))

    const unregisterPhysics = scheduler.register({
      id: 'world:physics',
      phase: 'physics',
      tick: (ctx) => sim.step(ctx.dt, ctx.elapsed),
    })

    const unregisterDom = scheduler.register({
      id: 'world:dom',
      phase: 'dom',
      tick() {
        applyWorldFrame(
          sim,
          {
            world: worldRef.current,
            headline: headlineRef.current,
            items: itemRefs.current,
            lenses: lensRefs.current,
          },
          measureHostRef.current,
          false,
        )

        const camSettled = sim.getCamera().settled
        if (camSettled && !prevCamSettledRef.current) syncBasinRect()
        prevCamSettledRef.current = camSettled

        const nextDockSettledRoom = sim.isDockSettled() ? sim.getActiveRoom() : null
        if (nextDockSettledRoom !== prevDockSettledRoomRef.current) {
          prevDockSettledRoomRef.current = nextDockSettledRoom
          setDockSettledRoom(nextDockSettledRoom)
          if (nextDockSettledRoom !== null) {
            measureAllToyLenses(lensRefs.current, measureHostRef.current)
          }
        }
        return false
      },
    })

    return () => {
      sim.setOnSettle(undefined)
      unregisterPhysics()
      unregisterDom()
    }
  }, [sim, scheduler, worldRef, headlineRef, itemRefs, lensRefs, syncBasinRect])

  useEffect(() => {
    const prevSide = prevRoomSideRef.current
    const nextSide = activeRoom ? ROOM_REGISTRY[activeRoom].side : null
    prevRoomSideRef.current = nextSide

    sim.setActiveRoom(activeRoom)
    if (!activeRoom) onClearPeek()
    scheduler.wake()

    if (!activeRoom) {
      settleCommitRef.current = null
      const timer = window.setTimeout(
        () => setSettledRoom(null),
        reducedMotion ? 0 : EXIT_SETTLE_HOLD_MS,
      )
      return () => window.clearTimeout(timer)
    }

    let committed = false
    let timerId: number | null = null
    const commit = (room: RoomId) => {
      if (committed || room !== activeRoom) return
      committed = true
      if (timerId !== null) window.clearTimeout(timerId)
      settleCommitRef.current = null
      setSettledRoom(room)
      focusRoomHeading(room)
    }

    const sameSide = prevSide !== null && prevSide === nextSide
    if (reducedMotion) {
      settleCommitRef.current = null
      timerId = window.setTimeout(() => commit(activeRoom), 0)
    } else if (sameSide) {
      settleCommitRef.current = null
      timerId = window.setTimeout(() => commit(activeRoom), SAME_SIDE_SETTLE_MS)
    } else {
      settleCommitRef.current = commit
      timerId = window.setTimeout(() => commit(activeRoom), CROSS_SIDE_SETTLE_CAP_MS)
    }

    return () => {
      settleCommitRef.current = null
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [activeRoom, reducedMotion, sim, scheduler, focusRoomHeading, onClearPeek])

  const dockSettled = activeRoom !== null && dockSettledRoom === activeRoom
  return { viewport, reducedMotion, settledRoom, dockSettled }
}
