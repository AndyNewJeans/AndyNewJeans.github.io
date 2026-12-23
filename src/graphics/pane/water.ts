import type { PaneFrameInput, PaneToyEmitter } from '@/engine/types'

export const MAX_DROPS = 96
const MAX_RADIUS = 8
const MAX_TRACKS = 384

interface WetSpot {
  x: number
  y: number
  r: number
  age: number
}

interface Drop extends WetSpot {
  vx: number
  vy: number
  life: number
  travel?: number
}

// Water and toys share CSS pixels from the glass's top-left corner.
export class GlassWater {
  readonly drops: Drop[] = []
  readonly tracks: WetSpot[] = []
  readonly creature = { x: 0, y: 0, rx: 0, ry: 0 }
  private width = 0
  private height = 0
  private dragId: PaneToyEmitter['id'] | undefined
  private dragX = 0
  private dragY = 0
  private nextDew = 0
  private trackIndex = 0
  private readonly random: () => number

  constructor(random = Math.random) {
    this.random = random
  }

  step(dt: number, input: PaneFrameInput, active: boolean): void {
    if (!active) {
      this.drops.length = 0
      this.tracks.length = 0
      this.trackIndex = 0
      this.dragId = undefined
      this.width = 0
      this.creature.rx = this.creature.ry = 0
      return
    }

    const { basinWidth: w, basinHeight: h, toys } = input
    const count = Math.min(24, Math.max(8, Math.round((w * h) / 36000)))
    if (this.width !== w || this.height !== h) {
      this.dragId = undefined
      this.width = w
      this.height = h
      this.drops.length = 0
      this.tracks.length = 0
      this.trackIndex = 0
      for (let i = 0; i < count; i++) this.dew(toys, true)
      this.nextDew = 1
    }
    for (const spot of this.tracks) spot.age = Math.min(1, spot.age + dt / 2.6)
    this.nextDew -= dt
    if (this.nextDew <= 0) {
      const add = Math.min(2, count - this.drops.length)
      for (let i = 0; i < add; i++) this.dew(toys, false)
      this.nextDew = ((0.8 + this.random() * 0.4) * 44) / count
    }

    const dragged = toys.find((t) => t.dragging)
    const decay = Math.exp(-7 * dt)
    if (dragged) {
      this.creature.x = dragged.nx * w
      this.creature.y = dragged.ny * h
    }
    const ease = 1 - Math.exp(-14 * dt)
    this.creature.rx += ((dragged?.rx ?? 0) * w - this.creature.rx) * ease
    this.creature.ry += ((dragged?.ry ?? 0) * h - this.creature.ry) * ease
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!
      if (dragged) this.pushAside(d, dragged)

      // A heavy drop alternately sticks to the grain and slips along a wet channel.
      const weight = Math.max(0, d.r - 3.75)
      const slip = weight ? Math.max(0, Math.sin(d.age * 3.8 + d.life)) ** 3 : 0
      const fall = weight * (5 + 48 * slip)
      const drift = fall ? fall * 0.095 * Math.sin(d.y * 0.12 + d.life) : 0
      d.x += drift * dt + (d.vx * (1 - decay)) / 7
      d.y += fall * dt + ((d.vy - fall) * (1 - decay)) / 7
      d.vx *= decay
      d.vy = fall + (d.vy - fall) * decay
      if (weight > 0 && d.vy > 2) {
        d.travel = (d.travel ?? 0) + d.vy * dt
        if (d.travel >= d.r * 0.55) {
          this.tracks[this.trackIndex] = { x: d.x, y: d.y, r: d.r * 0.84, age: 0 }
          this.trackIndex = (this.trackIndex + 1) % MAX_TRACKS
          d.travel = 0
        }
      }
      d.age += dt
      if (d.age >= d.life || d.x < 0 || d.x > w || d.y < 0 || d.y > h) {
        this.drops.splice(i, 1)
        continue
      }
    }
    // Keep collision checks local, even on a pane covered in fine rain.
    this.drops.sort((a, b) => a.x - b.x)
    for (let i = this.drops.length - 1; i > 0; i--) this.merge(i, this.drops[i]!)
    this.dragId = dragged?.id
    if (dragged) {
      this.dragX = dragged.nx * w
      this.dragY = dragged.ny * h
    }
  }

  private add(x: number, y: number, r: number, life: number, age = 0) {
    if (this.drops.length >= MAX_DROPS) {
      const oldest = this.drops.reduce((a, b) => (a.life - a.age < b.life - b.age ? a : b))
      this.drops.splice(this.drops.indexOf(oldest), 1)
    }
    this.drops.push({ x, y, r, life, age, vx: 0, vy: 0 })
  }

  private dew(toys: readonly PaneToyEmitter[], initial: boolean) {
    for (let i = 0; i < 8; i++) {
      const nx = 0.025 + this.random() * 0.95
      const ny = 0.025 + this.random() * 0.95
      if (Math.abs(nx - 0.5) < 0.28 && Math.abs(ny - 0.47) < 0.17) continue
      if (toys.some((t) => Math.abs(nx - t.nx) < t.rx && Math.abs(ny - t.ny) < t.ry)) continue
      const life = 12 + this.random() * 14
      this.add(
        nx * this.width,
        ny * this.height,
        1.1 + this.random() ** 4.5 * 4.65,
        life,
        initial ? life * (0.1 + this.random() * 0.82) : 0,
      )
      break
    }
  }

  private pushAside(d: Drop, toy: PaneToyEmitter) {
    // Project onto the whole drag segment so even a quick flick moves beads between frames.
    const x = toy.nx * this.width
    const y = toy.ny * this.height
    const sx = toy.id === this.dragId ? this.dragX - x : 0
    const sy = toy.id === this.dragId ? this.dragY - y : 0
    const t = Math.max(
      0,
      Math.min(1, ((d.x - x) * sx + (d.y - y) * sy) / Math.max(1, sx * sx + sy * sy)),
    )
    const dx = d.x - x - t * sx
    const dy = d.y - y - t * sy
    const rx = toy.rx * this.width + d.r
    const ry = toy.ry * this.height + d.r
    const distance = Math.hypot(dx / rx, dy / ry)
    if (distance >= 1) return
    const angle = distance > 0.001 ? Math.atan2(dy / ry, dx / rx) : Math.atan2(-sx, sy)
    const pushX = rx * Math.cos(angle) - dx
    const pushY = ry * Math.sin(angle) - dy
    d.x += pushX
    d.y += pushY
    d.vx += pushX * 2
    d.vy += pushY * 2
  }

  private merge(i: number, d: Drop) {
    for (let j = i - 1; j >= 0; j--) {
      const a = this.drops[j]!
      const dx = d.x - a.x
      if (dx > d.r + MAX_RADIUS) break
      const dy = d.y - a.y
      if (dx * dx + dy * dy > (d.r + a.r) ** 2) continue
      const volume = a.r ** 3 + d.r ** 3
      const share = d.r ** 3 / volume
      a.x += dx * share
      a.y += dy * share
      a.vx += (d.vx - a.vx) * share
      a.vy += (d.vy - a.vy) * share
      a.r = Math.min(MAX_RADIUS, Math.cbrt(volume))
      a.life = Math.max(a.life - a.age, d.life - d.age) + 0.2
      a.age = 0.2
      this.drops.splice(i, 1)
      return
    }
  }
}
