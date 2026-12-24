import { ROOM_IDS, type RoomId } from '@/domain'
import { createProgram } from '@/graphics/gl'
import vertex from './glass.vert?raw'
import fragment from './glass.frag?raw'
import type { CreatureMesh } from './mesh.worker'
import { articulation, eyeOpening, type Pose } from './pose'

function upload(gl: WebGL2RenderingContext, model: CreatureMesh) {
  const vao = gl.createVertexArray()
  const vertices = gl.createBuffer()
  const indices = gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
  gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW)
  let offset = 0
  for (const [index, size] of [3, 3, 4, 3].entries()) {
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, 13 * 4, offset * 4)
    offset += size
  }
  gl.bindVertexArray(null)
  return { vao, vertices, indices, parts: model.parts }
}

export const SIZE = 320

// Share a single depth buffer, program and GL context across all five controls.
// A 2D copy keeps the last frame visible when the scheduler goes to sleep.
function createStudio(worker: Worker) {
  const source = document.createElement('canvas')
  source.width = source.height = SIZE
  const gl = source.getContext('webgl2', { alpha: true, depth: true, antialias: true })
  if (!gl) return null
  const shader = createProgram(gl, vertex, fragment, [
    'body',
    'pivot',
    'angles',
    'offset',
    'night',
    'engaged',
    'bendNeck',
    'opening',
  ] as const)
  const u = shader.uniforms
  const meshes = new Map<RoomId, ReturnType<typeof upload>>()
  // Each model can replace its WebP independently as its buffers arrive.
  let active = true
  let complete: (ok: boolean) => void
  const ready = new Promise<boolean>((resolve) => { complete = resolve })
  function finish(ok: boolean) {
    if (!active) return
    active = false
    worker.terminate()
    complete(ok)
  }
  worker.onerror = () => finish(false)
  worker.onmessage = ({ data }: MessageEvent<CreatureMesh>) => {
    if (!active) return
    meshes.set(data.id, upload(gl, data))
    if (meshes.size === ROOM_IDS.length) finish(true)
  }

  shader.use()
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  return {
    ready,
    draw(
      ctx: CanvasRenderingContext2D,
      pose: Pose,
      opening = eyeOpening(pose.id, pose.night, pose.active > 0),
    ) {
      const mesh = meshes.get(pose.id)
      if (!mesh || gl.isContextLost()) return false
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.bindVertexArray(mesh.vao)
      gl.uniform1f(u.night, pose.night ? 1 : 0)
      gl.uniform1f(u.engaged, pose.active)
      gl.uniform1f(u.opening, opening)
      gl.uniform3f(u.body, pose.pitch, pose.roll, pose.roll * 0.38)
      for (const part of mesh.parts) {
        const transform = articulation(part.joint, pose)
        if (!transform) continue
        const [pivot, angles, offset] = transform
        gl.uniform1i(u.bendNeck, part.joint === 'head' ? 1 : 0)
        gl.uniform3fv(u.pivot, pivot)
        gl.uniform3fv(u.angles, angles)
        gl.uniform3fv(u.offset, offset ?? [0, 0, 0])
        gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, part.start * 4)
      }
      ctx.globalCompositeOperation = 'copy'
      ctx.drawImage(source, 0, 0)
      return true
    },
    dispose() {
      finish(false)
      for (const mesh of meshes.values()) {
        gl.deleteVertexArray(mesh.vao)
        gl.deleteBuffer(mesh.vertices)
        gl.deleteBuffer(mesh.indices)
      }
      shader.dispose()
    },
  }
}

let shared: ReturnType<typeof createStudio> = null
let users = 0
export function acquireStudio() {
  if (!shared) {
    // Build geometry in parallel with WebGL context and shader initialization.
    let worker: Worker | undefined
    try {
      worker = new Worker(new URL('./mesh.worker.ts', import.meta.url), { type: 'module' })
      worker.postMessage(ROOM_IDS)
      shared = createStudio(worker)
    } catch {
      // The static models remain usable without a worker or WebGL.
      return null
    } finally {
      if (!shared) worker?.terminate()
    }
  }
  if (!shared) return null
  users++
  return {
    ready: shared.ready,
    draw: shared.draw,
    release() {
      users--
      if (users === 0) {
        shared?.dispose()
        shared = null
      }
    },
  }
}
