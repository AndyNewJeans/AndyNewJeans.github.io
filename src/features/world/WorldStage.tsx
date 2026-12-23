import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { RoomId } from '@/domain'
import { WorldSimulation, createFrameScheduler, type GardenFrameInput } from '@/engine'
import { DockPeekCard } from './DockPeekCard'
import { RoomPortalLayer } from './RoomPortalLayer'
import { TerrariumBasin } from './TerrariumBasin'
import type { WorldStageProps } from './types'
import { useWorldInteractions } from './useWorldInteractions'
import { readInitialViewport, useWorldLifecycle } from './useWorldLifecycle'
import { readBasinViewportRect } from './worldDom'

export function WorldStage({
  lang,
  resolvedTheme,
  activeRoom,
  onSelectRoom,
  onGoHome,
  renderGarden,
  renderGlassSurface,
  renderSpecimen,
  renderRoom,
  onMeasureGlassHost,
  stageRef,
}: WorldStageProps) {
  const [engine] = useState(() => {
    const initial = readInitialViewport()
    return {
      sim: new WorldSimulation(initial.w, initial.h, { initialRoom: activeRoom }),
      scheduler: createFrameScheduler(),
    }
  })

  const gardenInputRef = useRef<GardenFrameInput>(engine.sim.getGardenInput())
  const viewportRef = useRef<HTMLElement | null>(null)
  const worldRef = useRef<HTMLDivElement | null>(null)
  const basinWrapRef = useRef<HTMLDivElement | null>(null)
  const headlineRef = useRef<HTMLDivElement | null>(null)
  const stageNavRef = useRef<HTMLElement | null>(null)
  const roomRefs = useRef<Partial<Record<RoomId, HTMLElement | null>>>({})
  const itemRefs = useRef<Partial<Record<RoomId, HTMLDivElement | null>>>({})
  const lensRefs = useRef<Partial<Record<RoomId, HTMLButtonElement | null>>>({})
  const headingRefs = useRef<Map<RoomId, HTMLHeadingElement | null>>(new Map())
  const activeRoomRef = useRef(activeRoom)
  const clearPeekRef = useRef<() => void>(() => {})

  useEffect(() => {
    activeRoomRef.current = activeRoom
  }, [activeRoom])

  const handleClearPeek = useCallback(() => clearPeekRef.current(), [])

  const syncBasinRect = useCallback(() => {
    const rect = readBasinViewportRect(basinWrapRef.current)
    if (rect) engine.sim.setBasinRect(rect)
  }, [engine])

  const getMotion = useCallback((id: RoomId) => engine.sim.getToyMotion(id), [engine])
  const setRoomRef = useCallback((id: RoomId, el: HTMLElement | null) => {
    roomRefs.current[id] = el
  }, [])
  const setItemRef = useCallback((id: RoomId, el: HTMLDivElement | null) => {
    itemRefs.current[id] = el
  }, [])
  const setLensRef = useCallback((id: RoomId, el: HTMLButtonElement | null) => {
    lensRefs.current[id] = el
  }, [])
  const setHeadingRef = useCallback((id: RoomId, el: HTMLHeadingElement | null) => {
    if (el) headingRefs.current.set(id, el)
    else headingRefs.current.delete(id)
  }, [])

  const focusRoomHeading = useCallback((room: RoomId | null): boolean => {
    if (!room) return false
    const heading = headingRefs.current.get(room)
    if (!heading) return false
    heading.focus({ preventScroll: true })
    return true
  }, [])

  useImperativeHandle(
    stageRef,
    () => ({
      focusActiveRoomHeading: () => focusRoomHeading(activeRoomRef.current),
      focusStageNav: () => {
        if (!stageNavRef.current) return false
        stageNavRef.current.focus({ preventScroll: true })
        return true
      },
    }),
    [focusRoomHeading],
  )

  const { viewport, reducedMotion, settledRoom, dockSettled } = useWorldLifecycle({
    sim: engine.sim,
    scheduler: engine.scheduler,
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
    onClearPeek: handleClearPeek,
  })

  const interactions = useWorldInteractions({
    sim: engine.sim,
    scheduler: engine.scheduler,
    activeRoom,
    reducedMotion,
    compact: viewport.compact,
    basinWrapRef,
    onSelectRoom,
  })

  useEffect(() => {
    clearPeekRef.current = interactions.clearPeek
  }, [interactions.clearPeek])

  const glassLive = activeRoom === null || !dockSettled

  return (
    <main ref={viewportRef} className="studio-viewport">
      <div className="room-ambient-wash" aria-hidden="true" />

      <div ref={worldRef} className="world">
        <TerrariumBasin
          lang={lang}
          resolvedTheme={resolvedTheme}
          activeRoom={activeRoom}
          hoveredRoom={interactions.hoveredRoom}
          draggingId={interactions.draggingId}
          ripplingId={interactions.ripplingId}
          glassLive={glassLive}
          reducedMotion={reducedMotion}
          basinWrapRef={basinWrapRef}
          headlineRef={headlineRef}
          stageNavRef={stageNavRef}
          gardenInputRef={gardenInputRef}
          scheduler={engine.scheduler}
          getMotion={getMotion}
          setItemRef={setItemRef}
          setLensRef={setLensRef}
          renderGarden={renderGarden}
          renderGlassSurface={renderGlassSurface}
          onGoHome={onGoHome}
          onDoubleClickBasin={interactions.onDoubleClickBasin}
          onBasinPointerEnter={syncBasinRect}
          onBasinPointerMove={interactions.onBasinPointerMove}
          onBasinPointerLeave={interactions.onBasinPointerLeave}
          onToyPointerDown={interactions.onToyPointerDown}
          onToyPointerMove={interactions.onToyPointerMove}
          onToyPointerUp={interactions.onToyPointerUp}
          onToyActivateKey={interactions.onToyActivateKey}
          onToyHoverStart={interactions.onToyHoverStart}
          onToyHoverEnd={interactions.onToyHoverEnd}
          onToyFocusChange={interactions.onToyFocusChange}
        />

        <RoomPortalLayer
          activeRoom={activeRoom}
          settledRoom={settledRoom}
          lang={lang}
          onSelectRoom={onSelectRoom}
          setRoomRef={setRoomRef}
          setHeadingRef={setHeadingRef}
          renderRoom={renderRoom}
        />
      </div>

      <DockPeekCard
        peek={interactions.dockPeek}
        activeRoom={activeRoom}
        compact={viewport.compact}
        viewportW={viewport.w}
        viewportH={viewport.h}
        lang={lang}
        renderSpecimen={renderSpecimen}
      />
    </main>
  )
}
