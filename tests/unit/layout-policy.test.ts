import { describe, expect, it } from 'vitest'
import { ROOM_IDS } from '@/domain'
import {
  BASIN_RADIUS_PX,
  COMPACT_BREAKPOINT_PX,
  COMPACT_MEDIA_QUERY,
  computeMetrics,
  computeRoomRects,
  getCameraTarget,
  WorldSimulation,
  isCompactViewport,
} from '@/engine'
import { WorldDom } from '@/features/world/worldDom'

describe('single layout policy (E1)', () => {
  it('switches cleanly between compact at 859px and wide desktop at 860px even when inner basin is narrower than 860px', () => {
    expect(COMPACT_BREAKPOINT_PX).toBe(860)
    expect(COMPACT_MEDIA_QUERY).toBe('(max-width: 859px)')
    expect(isCompactViewport(859)).toBe(true)
    expect(isCompactViewport(860)).toBe(false)

    const at859 = computeMetrics(859, 800)
    const at860 = computeMetrics(860, 800)

    expect(at859.compact).toBe(true)
    expect(at859.dockV).toBe(0)
    expect(at859.basinRadius).toBe(BASIN_RADIUS_PX)

    expect(at860.compact).toBe(false)
    // Inner basin width at 860px window is 828px (< 860), proving viewport mode != inner basin width
    expect(at860.basinW).toBe(828)
    expect(at860.basinW).toBeLessThan(COMPACT_BREAKPOINT_PX)
    expect(at860.dockV).toBeGreaterThan(0)
    expect(at860.basinRadius).toBe(BASIN_RADIUS_PX)

    const rects859 = computeRoomRects(at859)
    const rects860 = computeRoomRects(at860)
    for (const id of ROOM_IDS) {
      expect(rects859[id]).toEqual(rects859.about)
    }
    expect(rects860['agents']).not.toEqual(rects860.about)
    expect(rects860.plotline.left).toBeGreaterThan(0)
  })

  it.each([[568, 320], [844, 390]])('fits rooms between the header and dock at %i × %i', (width, height) => {
    const metrics = computeMetrics(width, height)
    const rects = computeRoomRects(metrics)
    for (const id of ROOM_IDS) {
      const [, cameraY] = getCameraTarget(id, metrics)
      const top = rects[id].top + cameraY
      expect(top).toBe(metrics.topChrome)
      expect(top + rects[id].height).toBe(height - metrics.dockH - metrics.rimGap)
    }
  })

  it('handles phone portrait/landscape rotation while keeping consistent basinRadius in DOM layout', () => {
    const portrait = computeMetrics(390, 844)
    const landscape = computeMetrics(844, 390)
    const wideLandscape = computeMetrics(860, 420)

    expect(portrait.compact).toBe(true)
    expect(landscape.compact).toBe(true)
    expect(wideLandscape.compact).toBe(false)

    const dom = new WorldDom()
    const basin = document.createElement('div')
    dom.basin.current = basin
    for (const id of ROOM_IDS) {
      dom.rooms[id].button.current = document.createElement('button')
      dom.rooms[id].item.current = document.createElement('div')
    }
    const sim = new WorldSimulation(portrait.w, portrait.h)
    for (const m of [portrait, landscape, wideLandscape]) {
      dom.layout(sim.resize(m.w, m.h))
      dom.paint(sim)
      expect(basin.style.borderRadius).toBe(m.basinRadius + 'px')
      expect(parseFloat(basin.style.width)).toBeCloseTo(m.basinW, 1)
      expect(parseFloat(basin.style.height)).toBeCloseTo(m.basinH, 1)
      for (const id of ROOM_IDS) {
        const style = dom.rooms[id].button.current!.style
        const size = parseFloat(style.width)
        expect(size).toBeGreaterThanOrEqual(52)
        expect(style.height).toBe(style.width)
        const { x, y } = sim.getBody(id)
        expect(x - size / 2).toBeGreaterThanOrEqual(0)
        expect(y + size / 2 + 18).toBeLessThanOrEqual(m.basinH)
      }
    }
  })

  it('only writes new dimensions when the rendered size changes', () => {
    const sim = new WorldSimulation(1280, 800)
    const dom = new WorldDom()
    const button = document.createElement('button')
    dom.rooms.about.button.current = button
    dom.rooms.about.item.current = document.createElement('div')
    dom.paint(sim)
    const changes = new MutationObserver(() => {})
    changes.observe(button, { attributes: true, attributeFilter: ['style'] })
    for (let i = 0; i < 60; i++) {
      sim.step(1 / 60)
      dom.paint(sim)
    }
    expect(changes.takeRecords()).toHaveLength(0)
    sim.setActiveRoom('agents')
    for (let i = 0; i < 180; i++) {
      sim.step(1 / 60)
      dom.paint(sim)
    }
    expect(changes.takeRecords().length).toBeGreaterThan(0)
    expect(button.style.width).toBe(sim.getMetrics().dockSize + 'px')
    dom.paint(sim)
    expect(changes.takeRecords()).toHaveLength(0)
    changes.disconnect()
  })
})
