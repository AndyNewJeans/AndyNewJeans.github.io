import { describe, expect, it } from 'vitest'
import { PaneMotion } from '@/graphics/pane/paneMotion'

const home = { docked: false, reducedMotion: false, isDark: false, basinRadius: 26, compact: false }
const pane = { basinWidth: 800, basinHeight: 400, cups: [] }
const frame = { now: 0, dt: 1 / 60 }

describe('Glass motion', () => {
  it('finishes the entrance and lighting transition when motion is reduced mid-frame', () => {
    const motion = new PaneMotion(home)
    motion.step(frame, pane)
    expect(motion.entry).toBe(0)
    motion.mode = { ...home, isDark: true }
    motion.step({ ...frame, now: 700 }, pane)
    expect(motion.entry).toBeCloseTo(0.5)
    expect(motion.dark).toBeGreaterThan(0)
    expect(motion.dark).toBeLessThan(1)
    expect(motion.raining).toBe(true)
    motion.changeHeadline()
    expect(motion.headlineFade).toBeLessThan(1)

    motion.mode = { ...motion.mode, reducedMotion: true }
    expect(motion.step({ ...frame, now: 716 }, pane)).toBe(true)
    expect(motion.entry).toBe(1)
    expect(motion.dark).toBe(1)
    expect(motion.headlineFade).toBe(1)
    expect(motion.raining).toBe(false)
    expect(motion.animating).toBe(false)
    expect(motion.step({ ...frame, now: 732 }, pane)).toBe(false)
  })

  it('clears a contact once on lift and redraws it only when it lands', () => {
    const motion = new PaneMotion({ ...home, reducedMotion: true })
    const cup = { id: 'about' as const, x: 400, y: 100, radius: 40, dragging: true }
    const input = { ...pane, cups: [cup] }
    expect(motion.step(frame, input)).toBe(true)
    expect(Array.from(motion.cups.slice(0, 4))).toEqual([0.5, 0.75, 20, 10])
    cup.radius = 0
    expect(motion.step(frame, input)).toBe(true)
    expect(motion.cups.every(value => value === 0)).toBe(true)
    cup.x = 600
    expect(motion.step(frame, input)).toBe(false)
    cup.radius = 40
    expect(motion.step(frame, input)).toBe(true)
    expect(motion.cups[0]).toBe(0.75)
  })
})
