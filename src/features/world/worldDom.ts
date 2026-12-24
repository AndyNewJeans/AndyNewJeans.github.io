import { ROOM_IDS, type RoomId } from '@/domain'
import {
  computeBasinRect,
  computeRoomRects,
  type BasinViewportRect,
  type LayoutMetrics,
  type WorldSimulation,
} from '@/engine'

export interface WorldDomRefs {
  readonly world: HTMLDivElement | null
  readonly headline: HTMLDivElement | null
  readonly items: Partial<Record<RoomId, HTMLDivElement | null>>
  readonly lenses: Partial<Record<RoomId, HTMLButtonElement | null>>
}

export function readBasinViewportRect(basinWrap: HTMLDivElement | null): BasinViewportRect | null {
  if (!basinWrap) return null
  const rect = basinWrap.getBoundingClientRect()
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  }
}

export function applyWorldLayout(
  m: LayoutMetrics,
  basinWrap: HTMLDivElement | null,
  roomEls: Partial<Record<RoomId, HTMLElement | null>>,
): void {
  if (basinWrap) {
    const basin = computeBasinRect(m)
    basinWrap.style.borderRadius = `${m.basinRadius}px`
    basinWrap.style.left = `${basin.left.toFixed(1)}px`
    basinWrap.style.top = `${basin.top.toFixed(1)}px`
    basinWrap.style.width = `${basin.width.toFixed(1)}px`
    basinWrap.style.height = `${basin.height.toFixed(1)}px`
  }

  const roomRects = computeRoomRects(m)
  for (const id of ROOM_IDS) {
    const el = roomEls[id]
    if (!el) continue
    const r = roomRects[id]
    el.style.left = `${r.left.toFixed(1)}px`
    el.style.top = `${r.top.toFixed(1)}px`
    el.style.width = `${r.width.toFixed(1)}px`
    el.style.height = `${r.height.toFixed(1)}px`
  }
}

export function applyWorldFrame(
  sim: WorldSimulation,
  refs: WorldDomRefs,
  forceMeasure = false,
): void {
  const cam = sim.getCamera()
  if (refs.world) {
    refs.world.style.transform = `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0)`
  }
  if (refs.headline) {
    refs.headline.style.opacity = sim.getHeadlineOpacity().toFixed(3)
  }

  for (const rs of sim.getToyRenderStates()) {
    const item = refs.items[rs.id]
    if (item) {
      item.style.transform = `translate3d(${rs.renderX.toFixed(2)}px, ${rs.renderY.toFixed(2)}px, 0) translate(-50%, -50%)`
      // Dataset assignments notify observers even if the value hasn't changed.
      const overCenter = String(rs.overCenter)
      const docked = String(rs.docked)
      if (item.dataset.overCenter !== overCenter) item.dataset.overCenter = overCenter
      if (item.dataset.docked !== docked) item.dataset.docked = docked
    }

    const lens = refs.lenses[rs.id]
    if (lens && (forceMeasure || rs.sizeChanged)) {
      lens.dataset.sz = `${rs.width}x${rs.height}`
      lens.style.width = `${rs.width}px`
      lens.style.height = `${rs.height}px`
      lens.style.borderRadius = rs.borderRadius >= 999 ? '9999px' : `${rs.borderRadius}px`
    }
  }
}
