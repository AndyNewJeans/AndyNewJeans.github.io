import { ROOM_IDS } from '@/domain'
import type { PaneFrameInput } from '@/engine/types'
import { createResources, RenderTarget, createProgram } from '@/graphics/gl'
import type { PaneMotion } from './paneMotion'
import {
  paintBasinHeadlineCanvas,
  type BasinHeadlineSpec,
} from './basinTextTexture'
import { WaterPass } from './waterPass'
import { createFoliage } from './foliage'
import blurFrag from './shaders/blur.frag?raw'
import fullscreenVert from './shaders/fullscreen.vert?raw'
import glassFrag from './shaders/glass.frag?raw'
import normalFrag from './shaders/normal.frag?raw'
import sceneFrag from './shaders/scene.frag?raw'

const NORMAL_UNIFORMS = ['uAspect'] as const
const SCENE_UNIFORMS = ['uTime', 'uDark'] as const
const BLUR_UNIFORMS = ['uSource', 'uStep'] as const
const GLASS_UNIFORMS = [
  'uBackground',
  'uBlur1',
  'uBlur2',
  'uBlur3',
  'uBlur4',
  'uNormal',
  'uRain',
  'uText',
  'uResolution',
  'uRadius',
  'uDark',
  'uSize',
  'uTextAlpha',
  'uTextEntry',
  'uCups[0]',
] as const

export interface PaneSize {
  readonly cssW: number
  readonly cssH: number
  readonly pixelW: number
  readonly pixelH: number
}

const SAMPLERS = {
  uBackground: 0, uBlur1: 1, uBlur2: 2, uBlur3: 3, uBlur4: 5,
  uNormal: 4, uText: 6, uRain: 7,
}

function createPaneResources(gl: WebGL2RenderingContext) {
  return createResources(({ keep, handle }) => {
    const normalProg = keep(createProgram(gl, fullscreenVert, normalFrag, NORMAL_UNIFORMS))
    const sceneProg = keep(createProgram(gl, fullscreenVert, sceneFrag, SCENE_UNIFORMS))
    const blurProg = keep(createProgram(gl, fullscreenVert, blurFrag, BLUR_UNIFORMS, { uSource: 0 }))
    const glass = glassFrag.replace('CUP_COUNT', String(ROOM_IDS.length))
    const glassProg = keep(createProgram(gl, fullscreenVert, glass, GLASS_UNIFORMS, SAMPLERS))
    const waterPass = keep(new WaterPass(gl))
    const vao = handle(gl.createVertexArray(), v => gl.deleteVertexArray(v), 'Cannot allocate pane VAO')
    const foliage = keep(createFoliage(gl))
    const textTex = handle(gl.createTexture(), tex => gl.deleteTexture(tex), 'Cannot allocate text texture')
    gl.bindTexture(gl.TEXTURE_2D, textTex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindTexture(gl.TEXTURE_2D, null)

    const tier = () => ({ h: keep(new RenderTarget(gl)), v: keep(new RenderTarget(gl)) })
    return {
      vao, normalProg, sceneProg, blurProg, glassProg, waterPass, foliage, textTex,
      normalRT: keep(new RenderTarget(gl)),
      sceneRT: keep(new RenderTarget(gl, { depth: true })),
      blurTiers: [tier(), tier(), tier(), tier()] as const,
    }
  })
}

function bind(gl: WebGL2RenderingContext, unit: number, texture: WebGLTexture | null) {
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, texture)
}

// One pass lives for the lifetime of a WebGL context. All caches are local
// to those textures, so a restored context starts with a clean slate.
export class PanePass {
  private readonly gl: WebGL2RenderingContext
  private readonly gpu: ReturnType<typeof createPaneResources>
  private readonly textCanvas = document.createElement('canvas')
  private lineBreaks: [number, number, number] = [-1, -1, -1]
  private resized = true
  private lastCanopyFrame = -1
  private lastCanopyDark = -1

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.gpu = createPaneResources(gl)
  }

  dispose() {
    this.gpu.dispose()
    this.textCanvas.width = this.textCanvas.height = 0
  }

  resize({ cssW, cssH, pixelW: pw, pixelH: ph }: PaneSize) {
    const normScale = Math.min(1, 1600 / Math.max(pw, ph))

    this.gpu.normalRT.ensureSize(pw * normScale, ph * normScale)
    this.gpu.sceneRT.ensureSize(pw * 0.7, ph * 0.7)

    let bw = this.gpu.sceneRT.width
    let bh = this.gpu.sceneRT.height
    for (const tier of this.gpu.blurTiers) {
      const nw = Math.max(4, Math.round(bw * 0.5))
      const nh = Math.max(4, Math.round(bh * 0.5))
      tier.h.ensureSize(nw, bh)
      tier.v.ensureSize(nw, nh)
      bw = nw
      bh = nh
    }

    this.gpu.waterPass.resize(cssW, cssH)
    this.resized = true
  }

  uploadText(size: PaneSize, headline: BasinHeadlineSpec, compact: boolean) {
    const { pixelW, pixelH, cssW, cssH } = size
    this.lineBreaks = paintBasinHeadlineCanvas(this.textCanvas, pixelW, pixelH, cssW, cssH, headline, compact)
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.gpu.textTex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.textCanvas)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
    gl.bindTexture(gl.TEXTURE_2D, null)
  }

  private renderCanopy(aspect: number, motion: PaneMotion) {
    const { gl, gpu } = this
    // The forest sits behind the leaves at the maximum optical depth.
    gpu.sceneRT.bind()
    gpu.sceneProg.use()
    gl.uniform1f(gpu.sceneProg.uniforms.uTime, motion.elapsed)
    gl.uniform1f(gpu.sceneProg.uniforms.uDark, motion.dark)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gpu.foliage.draw(aspect, motion.elapsed, motion.dark)
    gl.bindVertexArray(gpu.vao)

    // Each successive blur tier halves both dimensions.
    gpu.blurProg.use()
    let srcTex = gpu.sceneRT.texture
    let srcW = gpu.sceneRT.width
    for (const tier of gpu.blurTiers) {
      if (!srcTex) break
      tier.h.bind()
      bind(gl, 0, srcTex)
      gl.uniform2f(gpu.blurProg.uniforms.uStep, 1 / srcW, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      tier.v.bind()
      bind(gl, 0, tier.h.texture)
      gl.uniform2f(gpu.blurProg.uniforms.uStep, 0, 1 / tier.h.height)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      srcTex = tier.v.texture
      srcW = tier.v.width
    }
  }

  draw(size: PaneSize, motion: PaneMotion, input: PaneFrameInput) {
    const { gl, gpu } = this
    const { pixelW, pixelH, cssW, cssH } = size
    const aspect = cssW / cssH
    gl.bindVertexArray(gpu.vao)
    gpu.waterPass.step(motion.dt, input, motion.raining)

    if (this.resized) {
      gpu.normalRT.bind()
      gpu.normalProg.use()
      gl.uniform1f(gpu.normalProg.uniforms.uAspect, aspect)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    if (this.resized || this.lastCanopyDark !== motion.dark || this.lastCanopyFrame !== motion.canopyFrame) {
      this.renderCanopy(aspect, motion)
      this.lastCanopyFrame = motion.canopyFrame
      this.lastCanopyDark = motion.dark
    }
    this.resized = false

    const rain = gpu.waterPass.renderRain(pixelW, pixelH)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, pixelW, pixelH)
    gpu.glassProg.use()
    bind(gl, SAMPLERS.uBackground, gpu.sceneRT.texture)
    bind(gl, SAMPLERS.uBlur1, gpu.blurTiers[0].v.texture)
    bind(gl, SAMPLERS.uBlur2, gpu.blurTiers[1].v.texture)
    bind(gl, SAMPLERS.uBlur3, gpu.blurTiers[2].v.texture)
    bind(gl, SAMPLERS.uBlur4, gpu.blurTiers[3].v.texture)
    bind(gl, SAMPLERS.uNormal, gpu.normalRT.texture)
    bind(gl, SAMPLERS.uText, gpu.textTex)
    bind(gl, SAMPLERS.uRain, rain)

    const u = gpu.glassProg.uniforms
    gl.uniform2f(u.uResolution, pixelW, pixelH)
    gl.uniform1f(u.uRadius, motion.mode.basinRadius)
    gl.uniform1f(u.uDark, motion.dark)
    gl.uniform2f(u.uSize, cssW, cssH)
    gl.uniform1f(u.uTextAlpha, motion.headlineFade)
    gl.uniform4fv(u['uCups[0]'], motion.cups)
    gl.uniform4f(u.uTextEntry, ...this.lineBreaks, motion.entry)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
