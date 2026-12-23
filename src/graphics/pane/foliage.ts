import { GPUAllocationError, createProgram } from '@/graphics/gl'
import vertex from './shaders/foliage.vert?raw'
import fragment from './shaders/foliage.frag?raw'

export function createFoliagePrng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 0x3c6ef35f) >>> 0
    return state / 4294967296
  }
}

// Each shoot fans out from a shared root. The nearest sprays follow the
// edges of the pane, leaving the centre open for the etched lettering.
export function growCanopy() {
  const random = createFoliagePrng(314)
  const leaves: number[][] = []
  function shoot(
    x: number,
    y: number,
    depth: number,
    length: number,
    direction: number,
    count: number,
  ) {
    for (let i = 0; i < count; i++) {
      const angle = direction + (i / (count - 1) - 0.5) * 2.7 + (random() - 0.5) * 0.45
      const z = depth * (0.8 + random() * 0.4)
      leaves.push([
        x,
        y,
        z,
        length * (0.66 + random() * 0.62),
        angle,
        random() * 1.8 - 0.9,
        random() * 1.1 - 0.55,
        random(),
      ])
    }
  }

  for (let i = 0; i < 90; i++) {
    const x = random() * 1.18 - 0.08
    const y = random() * 1.23 - 0.1
    if (x < 0.4 && y > 0.55 && random() < 0.85) continue
    const depth = 0.26 + random() * 0.55
    shoot(x, y, depth, 0.118 + depth * 0.227, random() * 6.28, 5)
  }
  for (let i = 0; i < 24; i++) {
    const right = i < 18
    const x = right ? 0.63 + random() * 0.46 : random() * 0.28 - 0.05
    const y = random() * (right ? 1.08 : 0.53)
    shoot(x, y, 0.1 + random() * 0.21, 0.082 + random() * 0.095, right ? 0.9 : -0.8, 5)
  }
  shoot(0.95, 0.32, 0.055, 0.19, 1.3, 6)
  shoot(0.78, 0.04, 0.028, 0.17, 0.4, 5)
  shoot(0.89, 0.89, 0.06, 0.15, 2.1, 5)
  shoot(0.045, 0.16, 0.071, 0.14, -1.15, 4)
  shoot(0.29, -0.03, 0.072, 0.14, 0.25, 4)
  shoot(0.71, 0.52, 0.033, 0.129, -1.1, 4)
  shoot(0.97, 0.58, 0.042, 0.164, 1.45, 4)
  shoot(0.56, -0.02, 0.043, 0.145, 0.9, 4)
  return new Float32Array(leaves.sort((a, b) => a[2]! - b[2]!).flat())
}

// Reuse one curved mesh for all leaves. Vertex IDs index a 7 by 13 grid.
export function createFoliage(gl: WebGL2RenderingContext) {
  const program = createProgram(gl, vertex, fragment, [
    'uAspect',
    'uTime',
    'uDark',
  ] as const)
  const vao = gl.createVertexArray()
  const instances = gl.createBuffer()
  const indices = gl.createBuffer()
  let disposed = false
  const dispose = () => {
    if (disposed) return
    disposed = true
    if (instances) gl.deleteBuffer(instances)
    if (indices) gl.deleteBuffer(indices)
    if (vao) gl.deleteVertexArray(vao)
    program.dispose()
  }
  if (!vao || !instances || !indices) {
    dispose()
    throw new GPUAllocationError('Cannot allocate foliage mesh')
  }

  const leaves = growCanopy()
  const cells: number[] = []
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 6; col++) {
      const i = row * 7 + col
      cells.push(i, i + 1, i + 7, i + 7, i + 1, i + 8)
    }
  }
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(cells), gl.STATIC_DRAW)
  gl.bindBuffer(gl.ARRAY_BUFFER, instances)
  gl.bufferData(gl.ARRAY_BUFFER, leaves, gl.STATIC_DRAW)
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16)
    gl.vertexAttribDivisor(i, 1)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, null)
  gl.bindVertexArray(null)

  return {
    dispose,
    draw(aspect: number, time: number, dark: number) {
      program.use()
      gl.bindVertexArray(vao)
      const u = program.uniforms
      gl.uniform1f(u.uAspect, aspect)
      gl.uniform1f(u.uTime, time)
      gl.uniform1f(u.uDark, dark)
      gl.enable(gl.DEPTH_TEST)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.drawElementsInstanced(gl.TRIANGLES, cells.length, gl.UNSIGNED_SHORT, 0, leaves.length / 8)
      gl.disable(gl.DEPTH_TEST)
    },
  }
}
