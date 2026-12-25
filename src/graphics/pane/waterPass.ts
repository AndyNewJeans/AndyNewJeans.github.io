import type { PaneFrameInput } from '@/engine/types'
import { RenderTarget, createProgram, createResources } from '@/graphics/gl'
import fullscreenVert from './shaders/fullscreen.vert?raw'
import rainFrag from './shaders/rain.frag?raw'
import dropsVert from './shaders/drops.vert?raw'
import dropsFrag from './shaders/drops.frag?raw'
import { GlassWater } from './water'

const RAIN_UNIFORMS = ['uSize', 'uTime', 'uDraggedCup'] as const
const BATCH_SIZE = 192
const DROP_UNIFORMS = ['uSize', 'uDrops'] as const

function createWaterResources(gl: WebGL2RenderingContext) {
  return createResources(({ keep }) => ({
    rain: keep(new RenderTarget(gl)),
    rainProgram: keep(createProgram(gl, fullscreenVert, rainFrag, RAIN_UNIFORMS)),
    dropProgram: keep(createProgram(
      gl,
      dropsVert.replace('BATCH_SIZE', String(BATCH_SIZE)),
      dropsFrag,
      DROP_UNIFORMS,
    )),
  }))
}

export class WaterPass {
  private readonly gl: WebGL2RenderingContext
  private readonly resources: ReturnType<typeof createWaterResources>
  private readonly water = new GlassWater()
  private readonly instances = new Float32Array(BATCH_SIZE * 4)
  private active = false
  private time = 0
  private width = 0
  private height = 0

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.resources = createWaterResources(gl)
  }

  resize(width: number, height: number): void {
    this.width = width
    this.height = height
  }

  step(dt: number, input: PaneFrameInput, active: boolean): void {
    this.active = active
    if (active) this.time += dt
    this.water.step(dt, input, active)
  }

  // RGB stores height and two offset heights, alpha stores the wet track.
  // The background and interactive beads share the same surface and lighting.
  renderRain(w: number, h: number): WebGLTexture | null {
    const gl = this.gl
    const { rain: target, rainProgram, dropProgram } = this.resources
    const { drops, tracks } = this.water
    const scale = Math.min(1, 1800 / Math.max(w, h))
    target.ensureSize(w * scale, h * scale)
    if (!this.active) {
      target.clear()
      return target.texture
    }
    target.bind()
    rainProgram.use()
    const { cup } = this.water
    const rain = rainProgram.uniforms
    gl.uniform2f(rain.uSize, this.width, this.height)
    gl.uniform1f(rain.uTime, this.time)
    gl.uniform4f(
      rain.uDraggedCup,
      cup.x,
      this.height - cup.y,
      cup.radius > 1 ? cup.radius : 0,
      cup.radius,
    )
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!drops.length && !tracks.length) return target.texture

    dropProgram.use()
    const u = dropProgram.uniforms
    gl.uniform2f(u.uSize, this.width, this.height)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.MAX)
    let count = 0
    const draw = () => {
      if (!count) return
      gl.uniform4fv(u.uDrops, this.instances, 0, count * 4)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
      count = 0
    }
    const stamp = (x: number, y: number, radius: number, fade: number) => {
      const i = count * 4
      this.instances[i] = x
      this.instances[i + 1] = y
      this.instances[i + 2] = radius
      this.instances[i + 3] = fade
      if (++count === BATCH_SIZE) draw()
    }
    for (const d of drops) {
      const fade = Math.min(1, d.age / 0.22, (d.life - d.age) / 1.2)
      stamp(d.x, d.y, d.r * (0.55 + 0.45 * fade), fade)
    }
    // A negative radius selects a film stamp in the same draw batch.
    for (const t of tracks) {
      if (t.age < 1) stamp(t.x, t.y, -t.r * (1 - 0.4 * t.age), 1 - t.age)
    }
    draw()
    gl.blendEquation(gl.FUNC_ADD)
    gl.disable(gl.BLEND)
    return target.texture
  }

  dispose(): void {
    this.resources.dispose()
  }
}
