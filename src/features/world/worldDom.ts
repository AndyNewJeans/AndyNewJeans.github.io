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

export function defaultMeasureGlassHost(el: HTMLElement): void {
  el.dispatchEvent(new Event('glass-measure'))
}

export function readBasinViewportRect(
  basinWrap: HTMLDivElement | null,
): BasinViewportRect | null {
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
  measureHost: (el: HTMLElement) => void,
  forceMeasure = false,
): void {
  const cam = sim.getCamera()
  if (refs.world) {
    refs.world.style.transform = `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0)`
  }
  if (refs.headline) {
    refs.headline.style.opacity = sim.getHeadlineOpacity().toFixed(3)
  }

  const states = sim.getToyRenderStates()
  for (let i = 0; i < states.length; i++) {
    const rs = states[i]
    const item = refs.items[rs.id]
    const lens = refs.lenses[rs.id]

    if (item) {
      item.style.transform = `translate3d(${rs.renderX.toFixed(2)}px, ${rs.renderY.toFixed(2)}px, 0) translate(-50%, -50%)`
      item.dataset.overCenter = rs.overCenter ? 'true' : 'false'
      item.dataset.docked = rs.docked ? 'true' : 'false'
    }

    if (lens && (forceMeasure || rs.sizeChanged)) {
      lens.dataset.sz = `${rs.width}x${rs.height}`
      lens.style.width = `${rs.width}px`
      lens.style.height = `${rs.height}px`
      lens.style.borderRadius =
        rs.borderRadius >= 999 ? '9999px' : `${rs.borderRadius}px`
      measureHost(lens)
    }
  }
}

export function measureAllToyLenses(
  lenses: Partial<Record<RoomId, HTMLButtonElement | null>>,
  measureHost: (el: HTMLElement) => void,
): void {
  for (const id of ROOM_IDS) {
    const lens = lenses[id]
    if (lens) measureHost(lens)
  }
}
