import { describe, expect, it } from 'vitest'
import { ROOM_IDS } from '@/domain'
import {
  BASIN_RADIUS_PX,
  COMPACT_BREAKPOINT_PX,
  COMPACT_MEDIA_QUERY,
  computeMetrics,
  computeRoomRects,
  getCameraTarget,
  getToyShape,
  isCompactViewport,
} from '@/engine'
import { applyWorldLayout } from '@/features/world/worldDom'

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

    // Landscape phone uses scaled-down wide arrangement so all 5 toys fit vertically
    for (const id of ROOM_IDS) {
      const shape = getToyShape(id, landscape)
      expect(shape.w).toBeGreaterThanOrEqual(52)
      expect(shape.h).toBe(shape.w)
    }

    const basinWrap = document.createElement('div')
    const roomEls = Object.fromEntries(
      ROOM_IDS.map((id) => [id, document.createElement('section')]),
    )
    applyWorldLayout(wideLandscape, basinWrap, roomEls)
    expect(basinWrap.style.borderRadius).toBe(`${wideLandscape.basinRadius}px`)
    expect(parseFloat(basinWrap.style.width)).toBeCloseTo(wideLandscape.basinW, 1)
    expect(parseFloat(basinWrap.style.height)).toBeCloseTo(wideLandscape.basinH, 1)
  })
})
