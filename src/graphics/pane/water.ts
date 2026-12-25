import type { PaneFrameInput, CupContact } from '@/engine/types'

export const MAX_DROPS = 24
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
  travel: number
}

function hasDraggedSeal(cup: CupContact) {
  return cup.dragging && cup.radius > 0
}

// Water and cups share CSS pixels from the glass's top-left corner.
export class GlassWater {
  readonly drops: Drop[] = []
  readonly tracks: WetSpot[] = []
  readonly cup = { x: 0, y: 0, radius: 0 }
  private width = 0
  private height = 0
  private dragId: CupContact['id'] | undefined
  private count = 0
  private nextDew = 0
  private trackIndex = 0
  private readonly random: () => number

  constructor(random = Math.random) {
    this.random = random
  }

  step(dt: number, input: PaneFrameInput, active: boolean): void {
    const { basinWidth: w, basinHeight: h, cups } = input
    if (!active || this.width !== w || this.height !== h) {
      this.reset(active ? w : 0, active ? h : 0, cups)
    }
    if (!active) return

    this.replenish(dt, cups)
    this.updateContact(dt, cups.find(hasDraggedSeal))
    this.moveDrops(dt)

    // Sorting limits collisions to neighboring drops.
    this.drops.sort((a, b) => a.x - b.x)
    for (let i = this.drops.length - 1; i > 0; i--) this.merge(i, this.drops[i]!)
  }

  private moveDrops(dt: number) {
    const decay = Math.exp(-7 * dt)
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!
      this.advance(d, dt, decay)
      if (d.age >= d.life || d.x < 0 || d.x > this.width || d.y < 0 || d.y > this.height) this.drops.splice(i, 1)
    }
  }

  private reset(width: number, height: number, cups: readonly CupContact[]) {
    this.width = width
    this.height = height
    this.drops.length = this.tracks.length = this.trackIndex = 0
    this.dragId = undefined
    if (!width || !height) {
      this.cup.radius = 0
      return
    }
    this.count = Math.min(MAX_DROPS, Math.max(8, Math.round((width * height) / 36000)))
    for (let i = 0; i < this.count; i++) this.dew(cups, true)
    this.nextDew = 1
  }

  private replenish(dt: number, cups: readonly CupContact[]) {
    for (const spot of this.tracks) spot.age = Math.min(1, spot.age + dt / 2.6)
    this.nextDew -= dt
    if (this.nextDew <= 0) {
      const add = Math.min(2, this.count - this.drops.length)
      for (let i = 0; i < add; i++) this.dew(cups, false)
      this.nextDew = ((0.8 + this.random() * 0.4) * 44) / this.count
    }
  }

  private advance(d: Drop, dt: number, decay: number) {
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
      d.travel += d.vy * dt
      if (d.travel >= d.r * 0.55) {
        this.tracks[this.trackIndex] = { x: d.x, y: d.y, r: d.r * 0.84, age: 0 }
        this.trackIndex = (this.trackIndex + 1) % MAX_TRACKS
        d.travel = 0
      }
    }
    d.age += dt
  }

  private dew(cups: readonly CupContact[], initial: boolean) {
    for (let i = 0; i < 8; i++) {
      const nx = 0.025 + this.random() * 0.95
      const ny = 0.025 + this.random() * 0.95
      if (Math.abs(nx - 0.5) < 0.28 && Math.abs(ny - 0.47) < 0.17) continue
      const x = nx * this.width
      const y = ny * this.height
      if (cups.some(cup => Math.abs(x - cup.x) < cup.radius && Math.abs(y - cup.y) < cup.radius)) continue
      const life = 12 + this.random() * 14
      const r = 1.1 + this.random() ** 4.5 * 4.65
      const age = initial ? life * (0.1 + this.random() * 0.82) : 0
      this.drops.push({ x, y, r, life, age, vx: 0, vy: 0, travel: 0 })
      break
    }
  }

  private updateContact(dt: number, dragged: CupContact | undefined) {
    const target = dragged?.radius ?? 0
    this.cup.radius += (target - this.cup.radius) * (1 - Math.exp(-14 * dt))
    if (dragged) this.sweepCup(dragged)
    this.dragId = dragged?.id
  }

  private sweepCup({ id, x, y, radius }: CupContact) {
    // Project onto the path in contact with the glass. Lifting breaks the path.
    const cup = this.cup
    const continuous = id === this.dragId
    const sx = continuous ? cup.x - x : 0
    const sy = continuous ? cup.y - y : 0
    const lengthSquared = Math.max(1, sx * sx + sy * sy)
    cup.x = x
    cup.y = y
    for (const d of this.drops) {
      const t = Math.max(0, Math.min(1, ((d.x - x) * sx + (d.y - y) * sy) / lengthSquared))
      const dx = d.x - x - t * sx
      const dy = d.y - y - t * sy
      const edge = radius + d.r
      const distance = Math.hypot(dx, dy)
      if (distance >= edge) continue

      const angle = distance > 0.001 * edge ? Math.atan2(dy, dx) : Math.atan2(-sx, sy)
      const pushX = edge * Math.cos(angle) - dx
      const pushY = edge * Math.sin(angle) - dy
      d.x += pushX
      d.y += pushY
      d.vx += pushX * 2
      d.vy += pushY * 2
    }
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
