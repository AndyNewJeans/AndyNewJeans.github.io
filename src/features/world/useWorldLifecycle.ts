import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { RoomId } from '@/domain'
import { useMediaQuery, REDUCED_MOTION } from '@/platform'
import { useRoomTransition, type TransitionOptions } from './useRoomTransition'
import { BASIN_RADIUS_PX, isCompactViewport } from '@/engine'
import { applyWorldFrame, applyWorldLayout } from './worldDom'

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

interface UseWorldLifecycleParams extends TransitionOptions {
  readonly viewportRef: RefObject<HTMLElement | null>
  readonly worldRef: RefObject<HTMLDivElement | null>
  readonly basinWrapRef: RefObject<HTMLDivElement | null>
  readonly headlineRef: RefObject<HTMLDivElement | null>
  readonly itemRefs: RefObject<Partial<Record<RoomId, HTMLDivElement | null>>>
  readonly lensRefs: RefObject<Partial<Record<RoomId, HTMLButtonElement | null>>>
  readonly syncBasinRect: () => void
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
  const reducedMotion = useMediaQuery(REDUCED_MOTION)
  const prevCamSettledRef = useRef(true)

  useLayoutEffect(() => {
    sim.setReducedMotion(reducedMotion)
    scheduler.setReducedMotion(reducedMotion)
  }, [sim, scheduler, reducedMotion])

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
      unregisterPhysics()
      unregisterDom()
    }
  }, [sim, scheduler, worldRef, headlineRef, itemRefs, lensRefs, syncBasinRect])

  const settledRoom = useRoomTransition({
    activeRoom,
    sim,
    scheduler,
    roomRefs,
    focusRoomHeading,
    onClearPeek,
    compact: viewport.compact,
    reducedMotion,
  })

  return { viewport, reducedMotion, settledRoom }
}
