import { createRef } from 'react'
import { ROOM_IDS, type RoomId } from '@/domain'
import {
  computeBasinRect,
  computeRoomRects,
  coversHeadline,
  type CharmBody,
  type LayoutMetrics,
  type WorldRect,
  type WorldSimulation,
} from '@/engine'

function createRoomRefs() {
  return {
    section: createRef<HTMLElement>(),
    item: createRef<HTMLDivElement>(),
    button: createRef<HTMLButtonElement>(),
  }
}

export type RoomRefs = ReturnType<typeof createRoomRefs>

function place(el: HTMLElement | null, rect: WorldRect) {
  if (!el) return
  el.style.left = rect.left.toFixed(1) + 'px'
  el.style.top = rect.top.toFixed(1) + 'px'
  el.style.width = rect.width.toFixed(1) + 'px'
  el.style.height = rect.height.toFixed(1) + 'px'
}

function sizeButton(button: HTMLButtonElement, size: number, radius: number) {
  const width = size + 'px'
  if (button.style.width !== width) {
    button.style.width = width
    button.style.height = width
  }
  const corner = radius + 'px'
  if (button.style.borderRadius !== corner) button.style.borderRadius = corner
}

function paintSuspension(style: CSSStyleDeclaration, b: Readonly<CharmBody>) {
  // The face rotates relative to the link, which pivots at the cup.
  if (b.ring || b.face) {
    style.setProperty('--ring-angle', b.ring.toFixed(5) + 'rad')
    style.setProperty('--face-angle', (b.face - b.ring).toFixed(5) + 'rad')
  } else if (style.getPropertyValue('--ring-angle')) {
    style.removeProperty('--ring-angle')
    style.removeProperty('--face-angle')
  }

  if (b.lift) {
    style.setProperty('--rise', Math.max(0, b.lift).toFixed(4))
    style.setProperty('--press', Math.max(0, -b.lift).toFixed(4))
    style.setProperty('--pull-x', b.peelX.toFixed(4))
    style.setProperty('--pull-y', b.peelY.toFixed(4))
  } else if (style.getPropertyValue('--rise')) {
    for (const key of ['--rise', '--press', '--pull-x', '--pull-y']) style.removeProperty(key)
  }
}

function paintCharm(refs: RoomRefs, body: Readonly<CharmBody>, metrics: LayoutMetrics, docked: boolean) {
  const item = refs.item.current
  const button = refs.button.current
  if (!item || !button) return
  item.style.transform = `translate3d(${body.x.toFixed(2)}px, ${body.y.toFixed(2)}px, 0) translate(-50%, -50%)`
  paintSuspension(item.style, body)
  const overCenter = String(!docked && coversHeadline(body.x, body.y, metrics))
  if (item.dataset.overCenter !== overCenter) item.dataset.overCenter = overCenter

  const size = Math.round(body.size)
  const radius = docked ? Math.round(size * 0.26) : metrics.compact ? 26 : 40
  sizeButton(button, size, radius)
}

// Each stage owns its DOM targets. Only this module writes per-frame geometry.
export class WorldDom {
  readonly viewport = createRef<HTMLElement>()
  readonly world = createRef<HTMLDivElement>()
  readonly basin = createRef<HTMLDivElement>()
  readonly headline = createRef<HTMLDivElement>()
  readonly rooms = Object.fromEntries(
    ROOM_IDS.map(id => [id, createRoomRefs()]),
  ) as Record<RoomId, RoomRefs>

  observeSize(resize: (width: number, height: number) => void) {
    const target = this.viewport.current!
    const measure = () => resize(target.clientWidth || window.innerWidth, target.clientHeight || window.innerHeight)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(target)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }

  layout(metrics: LayoutMetrics) {
    const basin = this.basin.current
    place(basin, computeBasinRect(metrics))
    if (basin) basin.style.borderRadius = metrics.basinRadius + 'px'
    const rects = computeRoomRects(metrics)
    for (const id of ROOM_IDS) place(this.rooms[id].section.current, rects[id])
  }

  paint(sim: WorldSimulation) {
    const camera = sim.getCamera()
    const world = this.world.current
    const headline = this.headline.current
    if (world) world.style.transform = `translate3d(${camera.x.toFixed(2)}px, ${camera.y.toFixed(2)}px, 0)`
    if (headline) headline.style.opacity = sim.getHeadlineOpacity().toFixed(3)

    const docked = sim.getPhase() === 'docked'
    const metrics = sim.getMetrics()
    for (const body of sim.getBodies()) {
      paintCharm(this.rooms[body.id], body, metrics, docked)
    }
  }
}
