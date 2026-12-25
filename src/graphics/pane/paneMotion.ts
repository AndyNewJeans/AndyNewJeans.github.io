import { ROOM_IDS } from '@/domain'
import type { PaneFrameInput, FrameContext } from '@/engine/types'

export interface PaneRenderMode {
  readonly isDark: boolean
  readonly docked: boolean
  readonly reducedMotion: boolean
  readonly compact: boolean
  readonly basinRadius: number
}

const GREETING_ENTRY_MS = 1400
const CANOPY_SPEED = 0.72
const CANOPY_INTERVAL = CANOPY_SPEED / 20

function approach(value: number, target: number, amount: number, tolerance = 0.001) {
  const next = value + (target - value) * amount
  return Math.abs(target - next) < tolerance ? target : next
}

// Animation survives WebGL context loss. The canopy updates at 20 Hz while
// the water, text and cup contacts follow the display's frame rate.
export class PaneMotion {
  mode: PaneRenderMode
  readonly cups = new Float32Array(ROOM_IDS.length * 4)
  private entryStart: number | null = null
  private docked: number
  private text = 1
  dark: number
  entry: number
  elapsed = 0
  dt = 0
  raining = false
  animating = false

  constructor(mode: PaneRenderMode) {
    this.mode = mode
    this.dark = Number(mode.isDark)
    this.docked = Number(mode.docked)
    this.entry = Number(mode.docked || mode.reducedMotion)
  }

  get canopyFrame() { return Math.floor(this.elapsed / CANOPY_INTERVAL) }
  get headlineFade() { return Math.max(0, 1 - this.docked * 2.2) * this.text }

  changeHeadline() {
    this.entry = 1
    if (!this.mode.reducedMotion) this.text = 0.25
  }

  step(frame: FrameContext, input: PaneFrameInput) {
    const wasAnimating = this.animating
    this.dt = frame.dt
    this.advanceScene(frame.now)
    this.blendLightingAndText()
    return this.updateCups(input) || this.animating || wasAnimating
  }

  private advanceScene(now: number) {
    const { mode, dt } = this
    this.raining = !mode.docked && !mode.reducedMotion
    if (this.entry < 1) {
      this.entryStart ??= now
      this.entry = this.raining ? Math.min(1, (now - this.entryStart) / GREETING_ENTRY_MS) : 1
    }
    if (this.raining) this.elapsed += dt * CANOPY_SPEED
    else if (!mode.reducedMotion && this.docked < 0.998) this.elapsed += dt * 0.35 * (1 - this.docked)
  }

  private blendLightingAndText() {
    const { mode, dt } = this
    const reduced = mode.reducedMotion
    const blend = reduced ? 1 : 1 - Math.exp(-8 * dt)
    this.dark = approach(this.dark, Number(mode.isDark), blend)
    this.docked = approach(this.docked, Number(mode.docked), blend)
    this.text = approach(this.text, 1, reduced ? 1 : 1 - Math.exp(-10 * dt), 0.002)
    this.animating = this.raining || this.dark !== Number(mode.isDark) ||
      this.docked !== Number(mode.docked) || this.text !== 1
  }

  // Only WebGL uses normalized bottom-left coordinates and inverse radii.
  // Compare at shader precision so a still contact never wakes the glass.
  private updateCups({ basinWidth, basinHeight, cups }: PaneFrameInput) {
    let changed = false
    for (let i = 0; i < ROOM_IDS.length; i++) {
      const cup = cups[i]
      const j = i * 4
      // A lifted or docked cup has no optical contact, even if it moves.
      if (!cup?.radius) {
        if (this.cups[j + 2]) {
          this.cups.fill(0, j, j + 4)
          changed = true
        }
        continue
      }
      const x = Math.fround(cup.x / basinWidth)
      const y = Math.fround(1 - cup.y / basinHeight)
      const rx = Math.fround(basinWidth / cup.radius)
      const ry = Math.fround(basinHeight / cup.radius)
      if (this.cups[j] === x && this.cups[j + 1] === y &&
          this.cups[j + 2] === rx && this.cups[j + 3] === ry) continue
      this.cups[j] = x
      this.cups[j + 1] = y
      this.cups[j + 2] = rx
      this.cups[j + 3] = ry
      changed = true
    }
    return changed
  }
}
