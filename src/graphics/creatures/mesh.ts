// Orthographic studio coordinates. X points right, Y down, Z towards the viewer.
// Each sculpted part is a grid of rings, baked once, then posed by its joint.
export type Point = [number, number, number]
type Knot = [number, number, number, number] // center and radius
type Surface = (u: number, v: number) => Point
export type Joint =
  | 'body'
  | 'head'
  | 'tail'
  | 'left'
  | 'right'
  | 'mail'
  | 'frog'
  | 'top'
  | 'middle'
  | 'pollen'

const { sin, cos, PI, hypot } = Math
function subtract(a: Point, b: Point): Point {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function normal(a: Point, b: Point): Point {
  const x = a[1] * b[2] - a[2] * b[1]
  const y = a[2] * b[0] - a[0] * b[2]
  const z = a[0] * b[1] - a[1] * b[0]
  const length = hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}

// Uniform Catmull-Rom spline through the glassblower's control rings.
function spline(path: Knot[], t: number): Knot {
  const q = Math.max(0, Math.min(1, t)) * (path.length - 1)
  const i = Math.floor(q)
  const s = q - i
  const a = path[Math.max(0, i - 1)]!
  const b = path[i]!
  const c = path[i + 1] ?? b
  const d = path[i + 2] ?? c
  return b.map((n, k) => {
    const m = c[k]! - n
    const p = (c[k]! - a[k]!) * 0.5
    const r = (d[k]! - n) * 0.5
    return n + s * (p + s * (3 * m - 2 * p - r + s * (p + r - 2 * m)))
  }) as Knot
}

// Surface identifiers shared with glass.vert and glass.frag.
const EYE = 5
export const FACE = 6

export class Sculpture {
  readonly vertices: number[] = []
  readonly indices: number[] = []
  readonly parts: { joint: Joint; start: number; count: number }[] = []
  joint: Joint = 'body'

  private surface(
    color: number,
    glass: number,
    rows: number,
    sides: number,
    sample: Surface,
    pattern = 0,
  ) {
    const start = this.indices.length
    const rgb = [color >> 16, (color >> 8) & 255, color & 255].map((n) => n / 255)
    const eps = 0.0001
    for (let y = 0; y <= rows; y++) {
      const v = Math.max(eps, Math.min(1 - eps, y / rows))
      for (let x = 0; x <= sides; x++) {
        const u = x / sides
        const a = subtract(sample(u + eps, v), sample(u - eps, v))
        const b = subtract(sample(u, v + eps), sample(u, v - eps))
        const index = this.vertices.length / 13
        this.vertices.push(
          ...sample(u, v),
          ...normal(a, b),
          ...rgb,
          glass,
          cos(2 * PI * u) * sin(PI * v),
          -cos(PI * v),
          pattern,
        )
        if (x && y) {
          const prev = index - sides - 1
          this.indices.push(prev - 1, prev, index, prev - 1, index, index - 1)
        }
      }
    }
    const last = this.parts.at(-1)
    if (last && last.joint === this.joint) last.count = this.indices.length - last.start
    else this.parts.push({ joint: this.joint, start, count: this.indices.length - start })
  }

  bead(color: number, center: Point, radii: Point, angle = 0, glass = 0.4, pattern = 0, power = 1) {
    const [rx, ry, rz] = radii
    const [x, y, z] = center
    const shape = (s: number) => (power === 1 ? s : Math.sign(s) * Math.abs(s) ** power)
    const detail = Math.max(...radii) > 10 ? 32 : 12
    this.surface(
      color,
      glass,
      detail,
      detail * 2,
      (u, v) => {
        const dx = rx * shape(cos(2 * PI * u) * sin(PI * v))
        const dy = -ry * shape(cos(PI * v))
        return [
          x + dx * cos(angle) - dy * sin(angle),
          y + dy * cos(angle) + dx * sin(angle),
          z - rz * shape(sin(2 * PI * u) * sin(PI * v)),
        ]
      },
      pattern,
    )
  }

  // A shallow glass cap follows the slope of the face. Its local XY coordinates
  // also anchor the iris and eyelids as the head turns.
  eye(center: Point, size: [number, number], slope: [number, number], angle = 0) {
    this.surface(
      0x160f0c,
      0,
      20,
      40,
      (u, v) => {
        const x = size[0] * cos(2 * PI * u) * sin(PI * v)
        const y = -size[1] * cos(PI * v)
        const dx = x * cos(angle) - y * sin(angle)
        const dy = x * sin(angle) + y * cos(angle)
        const depth = -size[0] * 0.5 * sin(2 * PI * u) * sin(PI * v)
        return [center[0] + dx, center[1] + dy, center[2] + dx * slope[0] + dy * slope[1] + depth]
      },
      EYE,
    )
  }

  thread(color: number, path: Knot[], glass = 0.35, depth = 1) {
    // Cache the tangent frame per ring, shared by all vertices in that ring.
    const rings = new Map<number, number[]>()
    this.surface(
      color,
      glass,
      (path.length - 1) * 6,
      path[1]![3] > 4 ? 32 : 14,
      (u, v) => {
        let ring = rings.get(v)
        if (!ring) {
          const a = spline(path, v - 0.001)
          const b = spline(path, v + 0.001)
          const dir = Math.atan2(b[1] - a[1], b[0] - a[0])
          ring = [...spline(path, v), -sin(dir), cos(dir)]
          rings.set(v, ring)
        }
        const r = Math.max(0.001, ring[3]!)
        return [
          ring[0]! + ring[4]! * r * cos(2 * PI * u),
          ring[1]! + ring[5]! * r * cos(2 * PI * u),
          ring[2]! + depth * r * sin(2 * PI * u),
        ]
      },
      this.joint === 'head' ? FACE : 0,
    )
  }
}
