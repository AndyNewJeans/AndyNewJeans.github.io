import { useEffect, useLayoutEffect, useState } from 'react'
import type { RoomId } from '@/domain'
import { WorldSimulation, FrameScheduler } from '@/engine'
import { useMediaQuery, REDUCED_MOTION } from '@/platform'
import { useRoomTransition } from './useRoomTransition'
import type { World } from './types'
import { WorldDom } from './worldDom'

function createWorld(initialRoom: RoomId | null, reducedMotion: boolean): World {
  const sim = new WorldSimulation(window.innerWidth, window.innerHeight, { initialRoom, reducedMotion })
  return { sim, scheduler: new FrameScheduler(), dom: new WorldDom() }
}

export function useWorld(activeRoom: RoomId | null) {
  const reducedMotion = useMediaQuery(REDUCED_MOTION)
  const [world] = useState(() => createWorld(activeRoom, reducedMotion))
  const { sim, scheduler } = world
  const dom: WorldDom = world.dom
  const [viewport, setViewport] = useState(() => sim.getMetrics())

  useLayoutEffect(() => {
    sim.setReducedMotion(reducedMotion)
    scheduler.wake()
  }, [sim, scheduler, reducedMotion])

  useLayoutEffect(() => {
    dom.layout(sim.getMetrics())
    dom.paint(sim)
    return dom.observeSize((w, h) => {
      const current = sim.getMetrics()
      if (current.w === w && current.h === h) return
      const next = sim.resize(w, h)
      dom.layout(next)
      dom.paint(sim)
      setViewport(next)
      scheduler.wake()
    })
  }, [sim, dom, scheduler])

  useEffect(() => {
    const physics = scheduler.register('physics', ctx => sim.step(ctx.dt))
    const paint = scheduler.register('dom', () => {
      dom.paint(sim)
      return false
    })
    return () => {
      physics()
      paint()
    }
  }, [sim, scheduler, dom])

  const settledRoom = useRoomTransition(world, activeRoom, viewport.compact, reducedMotion)
  return { world, viewport, reducedMotion, settledRoom }
}
