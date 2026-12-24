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

interface SurfaceSpec {
  color: number
  glass: number
  rows: number
  sides: number
  sample: Surface
  pattern: number
}

export class Sculpture {
  private readonly surfaces: SurfaceSpec[] = []
  private readonly parts: { joint: Joint; start: number; count: number }[] = []
  private vertexCount = 0
  private indexCount = 0
  joint: Joint = 'body'

  private surface(
    color: number,
    glass: number,
    rows: number,
    sides: number,
    sample: Surface,
    pattern = 0,
  ) {
    this.surfaces.push({ color, glass, rows, sides, sample, pattern })
    this.vertexCount += (rows + 1) * (sides + 1)
    const count = 6 * rows * sides
    const last = this.parts.at(-1)
    if (last && last.joint === this.joint) last.count += count
    else this.parts.push({ joint: this.joint, start: this.indexCount, count })
    this.indexCount += count
  }

  // Count the rings first so each mesh uses exactly two transferable buffers.
  bake() {
    const vertices = new Float32Array(this.vertexCount * 13)
    const indices = new Uint32Array(this.indexCount)
    let vertex = 0
    let cell = 0
    const eps = 0.0001
    for (const { color, glass, rows, sides, sample, pattern } of this.surfaces) {
      const red = (color >> 16) / 255
      const green = ((color >> 8) & 255) / 255
      const blue = (color & 255) / 255
      for (let y = 0; y <= rows; y++) {
        const v = Math.max(eps, Math.min(1 - eps, y / rows))
        const latitude = sin(PI * v)
        const height = -cos(PI * v)
        for (let x = 0; x <= sides; x++, vertex++) {
          const u = x / sides
          const a = subtract(sample(u + eps, v), sample(u - eps, v))
          const b = subtract(sample(u, v + eps), sample(u, v - eps))
          const [px, py, pz] = sample(u, v)
          const [nx, ny, nz] = normal(a, b)
          vertices.set([
            px, py, pz, nx, ny, nz, red, green, blue, glass,
            cos(2 * PI * u) * latitude, height, pattern,
          ], vertex * 13)
          if (x && y) {
            const prev = vertex - sides - 1
            indices.set([prev - 1, prev, vertex, prev - 1, vertex, vertex - 1], cell)
            cell += 6
          }
        }
      }
    }
    return { vertices, indices, parts: this.parts }
  }

  bead(color: number, center: Point, radii: Point, angle = 0, glass = 0.4, pattern = 0, power = 1) {
    const [rx, ry, rz] = radii
    const [x, y, z] = center
    const ca = cos(angle)
    const sa = sin(angle)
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
          x + dx * ca - dy * sa,
          y + dy * ca + dx * sa,
          z - rz * shape(sin(2 * PI * u) * sin(PI * v)),
        ]
      },
      pattern,
    )
  }

  // A shallow glass cap follows the slope of the face. Its local XY coordinates
  // also anchor the iris and eyelids as the head turns.
  eye(center: Point, size: [number, number], slope: [number, number], angle = 0) {
    const ca = cos(angle)
    const sa = sin(angle)
    this.surface(
      0x160f0c,
      0,
      20,
      40,
      (u, v) => {
        const x = size[0] * cos(2 * PI * u) * sin(PI * v)
        const y = -size[1] * cos(PI * v)
        const dx = x * ca - y * sa
        const dy = x * sa + y * ca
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
