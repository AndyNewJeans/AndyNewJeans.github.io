import { describe, expect, it } from 'vitest'
import type { PaneFrameInput } from '@/engine/types'
import { GlassWater, MAX_DROPS } from '@/graphics/pane/water'
import { createFoliagePrng } from '@/graphics/pane/foliage'

function basin() {
  const water = new GlassWater(createFoliagePrng(71))
  const input: PaneFrameInput = {
    basinWidth: 1000,
    basinHeight: 600,
    cups: [],
  }
  water.step(1 / 60, input, true)
  return { water, input }
}

function bead(x: number, y: number, r = 3) {
  return { x, y, vx: 0, vy: 0, travel: 0, r, age: 1, life: 5 }
}

describe('glass basin water', () => {
  it('rests clear of the title and evolves deterministically without cursor state', () => {
    const { water, input } = basin()
    expect(water.drops.length).toBeGreaterThan(5)
    const mirror = basin()
    for (let i = 0; i < 45; i++) {
      water.step(1 / 60, input, true)
      mirror.water.step(1 / 60, mirror.input, true)
    }
    expect(water.drops).toEqual(mirror.water.drops)
    expect(water.tracks).toEqual(mirror.water.tracks)
    expect(water.drops.every((d) => Math.abs(d.x - 500) > 240 || Math.abs(d.y - 300) > 80)).toBe(
      true,
    )
  })

  it('bounds ambient droplet count and never creates trails when no toy is dragged', () => {
    const { water, input } = basin()
    const idle = basin()
    const stationaryToy = {
      id: 'about' as const,
      x: 200,
      y: 150,
      radius: 70,
      dragging: false,
    }
    const withStationary = { ...input, cups: [stationaryToy] }
    for (let i = 0; i < 240; i++) {
      stationaryToy.x = 200 + Math.sin(i * 0.05) * 4
      stationaryToy.y = 150 + Math.cos(i * 0.05) * 2.4
      water.step(1 / 60, withStationary, true)
      idle.water.step(1 / 60, idle.input, true)
      expect(water.drops.length).toBeLessThanOrEqual(MAX_DROPS)
      expect(water.cup.radius).toBe(0)
    }
  })

  it('clears rain when the basin is inactive', () => {
    const { water, input } = basin()
    water.step(0.02, input, false)
    expect(water.drops).toHaveLength(0)
    expect(water.tracks).toHaveLength(0)
  })

  it('pushes droplets outside a dragged cup along its path', () => {
    const { water, input } = basin()
    const d = bead(515, 300)
    water.drops.push(d)
    const toy = { id: 'about' as const, x: 500, y: 300, radius: 70, dragging: false }
    water.step(0.02, { ...input, cups: [toy] }, true)
    expect(d.x).toBe(515)
    toy.dragging = true
    water.step(0.02, { ...input, cups: [toy] }, true)
    expect(d.x).toBeGreaterThan(570)
    expect(water.cup.x).toBe(500)
    expect(water.cup.radius).toBeGreaterThan(0)
    const betweenFrames = bead(700, 301)
    water.drops.push(betweenFrames)
    toy.x = 900
    water.step(0.02, { ...input, cups: [toy] }, true)
    expect(betweenFrames.y).toBeGreaterThan(360)
    expect(water.cup.x).toBe(900)
    for (let i = 0; i < 30; i++) water.step(0.02, input, true)
    expect(water.cup.radius).toBeLessThan(1)
  })

  it('never sweeps the gap between the last contact and a reseated cup', () => {
    const { water, input } = basin()
    const cup = { id: 'about' as const, x: 300, y: 300, radius: 70, dragging: true }
    const frame = { ...input, cups: [cup] }
    const drop = bead(500, 301)
    water.drops.push(drop)
    water.step(0.02, frame, true)
    cup.radius = 0
    cup.x = 500
    water.step(0.02, frame, true)
    cup.radius = 70
    cup.x = 700
    water.step(0.02, frame, true)
    expect(drop).toMatchObject({ x: 500, y: 301, vx: 0, vy: 0 })
  })

  it('leaves a fading track behind a falling drop while small beads stay pinned', () => {
    const { water, input } = basin()
    water.drops.length = 0
    const heavy = bead(400, 300, 5.8)
    const small = bead(500, 300, 1.4)
    water.drops.push(heavy, small)
    for (let i = 0; i < 100; i++) water.step(1 / 60, input, true)
    expect(small.y).toBe(300)
    expect(heavy.y).toBeGreaterThan(315)
    expect(water.tracks.length).toBeGreaterThan(2)
    const first = water.tracks[0]!
    expect(first.y).toBeLessThan(heavy.y)
    expect(Math.abs(first.x - 400)).toBeLessThan(heavy.r)
    for (let i = 0; i < 180; i++) water.step(1 / 60, input, true)
    expect(first.age).toBe(1)
  })

  it('coalesces, slides under gravity and evaporates', () => {
    const { input } = basin()
    // Keep ambient rain out of the path so it cannot replenish the merged drop.
    const water = new GlassWater(() => 0.5)
    water.step(0.02, input, true)
    water.drops.push(bead(500, 300, 5), bead(508, 300, 5))
    water.step(0.02, input, true)
    expect(water.drops).toHaveLength(1)
    const merged = water.drops[0]!
    expect(merged.r ** 3).toBeCloseTo(250)
    for (let i = 0; i < 30; i++) water.step(0.02, input, true)
    expect(merged.y).toBeGreaterThan(301)
    for (let i = 0; i < 200; i++) water.step(0.02, input, true)
    expect(water.drops).not.toContain(merged)
  })
})
