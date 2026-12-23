import type { FrameContext, GardenFrameInput } from '@/engine/types'
import {
  RenderTarget,
  createProgram,
  createWebGL2Context,
  type CompiledProgram,
  type ManagedGLContext,
} from '@/graphics/gl'
import {
  paintBasinHeadlineCanvas,
  type BasinHeadlineSpec,
} from './basinTextTexture'
import { ClarityPass } from './clarityPass'
import {
  acquireFoliageAtlas,
  type FoliageAtlas,
  type FoliageAtlasLease,
  type FoliageLayerSource,
} from './foliageAtlas'
import blurFrag from './shaders/blur.frag?raw'
import fullscreenVert from './shaders/fullscreen.vert?raw'
import glassFrag from './shaders/glass.frag?raw'
import normalFrag from './shaders/normal.frag?raw'
import sceneFrag from './shaders/scene.frag?raw'

export interface GardenRenderMode {
  readonly isDark: boolean
  readonly docked: boolean
  readonly reducedMotion: boolean
}

export interface GardenRendererOptions {
  readonly initialMode?: GardenRenderMode
  readonly initialHeadline?: BasinHeadlineSpec
  readonly onNeedsFrame?: () => void
  readonly onWebGLStateChange?: (active: boolean) => void
}

const NORMAL_UNIFORMS = ['uAspect'] as const
const SCENE_UNIFORMS = [
  'uFar',
  'uNear',
  'uView',
  'uAspect',
  'uTime',
  'uDark',
] as const
const BLUR_UNIFORMS = ['uSource', 'uStep'] as const
const GLASS_UNIFORMS = [
  'uBackground',
  'uBlur1',
  'uBlur2',
  'uBlur3',
  'uNormal',
  'uClarity',
  'uText',
  'uResolution',
  'uView',
  'uDark',
  'uDocked',
  'uTextAlpha',
] as const

interface BlurTier {
  readonly h: RenderTarget
  readonly v: RenderTarget
}

interface GPUResources {
  readonly vao: WebGLVertexArrayObject
  readonly normalProg: CompiledProgram<(typeof NORMAL_UNIFORMS)[number]>
  readonly sceneProg: CompiledProgram<(typeof SCENE_UNIFORMS)[number]>
  readonly blurProg: CompiledProgram<(typeof BLUR_UNIFORMS)[number]>
  readonly glassProg: CompiledProgram<(typeof GLASS_UNIFORMS)[number]>
  readonly normalRT: RenderTarget
  readonly sceneRT: RenderTarget
  readonly blurTiers: readonly [BlurTier, BlurTier, BlurTier]
  readonly farTex: WebGLTexture
  readonly nearTex: WebGLTexture
  readonly textTex: WebGLTexture
  readonly clarityPass: ClarityPass
}

const TRANSPARENT_PIXEL = new Uint8Array([0, 0, 0, 0])

function createPlaceholderTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()
  if (!tex) {
    throw new Error('Failed to allocate placeholder WebGLTexture')
  }
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    TRANSPARENT_PIXEL,
  )
  gl.bindTexture(gl.TEXTURE_2D, null)
  return tex
}

function uploadLayerTexture(
  gl: WebGL2RenderingContext,
  tex: WebGLTexture,
  source: FoliageLayerSource,
  preFlipped: boolean,
): void {
  gl.bindTexture(gl.TEXTURE_2D, tex)
  // Avoid UNPACK_FLIP_Y_WEBGL for ImageBitmap (ignored/warned per WebGL2 spec)
  const needsFlip = !preFlipped && !(typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, needsFlip ? 1 : 0)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  if (needsFlip) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
  }
  gl.bindTexture(gl.TEXTURE_2D, null)
}

export class GardenRenderer {
  private readonly presentCanvas: HTMLCanvasElement
  private readonly presentCtx: CanvasRenderingContext2D | null
  private readonly offscreenCanvas: HTMLCanvasElement
  private readonly textCanvas: HTMLCanvasElement
  private readonly onNeedsFrame: (() => void) | undefined
  private readonly onWebGLStateChange: ((active: boolean) => void) | undefined

  private glContext: ManagedGLContext | null = null
  private gpu: GPUResources | null = null
  private foliageLease: FoliageAtlasLease | null = null
  private foliageGeneration = 0

  private mode: GardenRenderMode
  private headline: BasinHeadlineSpec
  private cssW = 0
  private cssH = 0
  private pixelW = 0
  private pixelH = 0

  private needsNormalBake = true
  private needsTextUpload = true
  private dirty = true
  private hasRenderedFrame = false
  private disposed = false

  private elapsed = 0
  private viewX = 0
  private viewY = 0
  private darkBlend: number
  private dockedBlend: number
  private textBlend = 1
  private lastReducedPointerSeq = -1
  private lastReducedPointerInside = false

  constructor(
    presentCanvas: HTMLCanvasElement,
    options: GardenRendererOptions = {},
  ) {
    this.presentCanvas = presentCanvas
    this.onNeedsFrame = options.onNeedsFrame
    this.onWebGLStateChange = options.onWebGLStateChange
    this.mode = options.initialMode ?? {
      isDark: false,
      docked: false,
      reducedMotion: false,
    }
    this.headline = options.initialHeadline ?? {
      title: '',
      subtitle: '',
      lang: 'en',
    }
    this.darkBlend = this.mode.isDark ? 1 : 0
    this.dockedBlend = this.mode.docked ? 1 : 0

    this.offscreenCanvas = document.createElement('canvas')
    this.textCanvas = document.createElement('canvas')
    this.glContext = createWebGL2Context(this.offscreenCanvas, {
      onContextLost: () => this.handleContextLost(),
      onContextRestored: () => this.handleContextRestored(),
    })

    // Only acquire the 2D presentation context if WebGL2 initialized, preserving
    // the CSS conservatory gradient fallback when WebGL2 is unavailable.
    this.presentCtx = this.glContext ? presentCanvas.getContext('2d') : null

    if (this.glContext && this.presentCtx) {
      this.initGPUResources()
      this.onWebGLStateChange?.(this.gpu !== null)
    } else {
      this.glContext?.dispose()
      this.glContext = null
      this.onWebGLStateChange?.(false)
    }
  }

  isSupported(): boolean {
    return this.glContext !== null && this.presentCtx !== null && !this.disposed
  }

  // fallow-ignore-next-line unused-class-member -- invoked via rendererRef.current in WiredGlassGarden.tsx
  setMode(nextMode: GardenRenderMode): void {
    if (
      this.mode.isDark === nextMode.isDark &&
      this.mode.docked === nextMode.docked &&
      this.mode.reducedMotion === nextMode.reducedMotion
    ) {
      return
    }
    this.mode = {
      isDark: nextMode.isDark,
      docked: nextMode.docked,
      reducedMotion: nextMode.reducedMotion,
    }
    this.dirty = true
  }

  // fallow-ignore-next-line unused-class-member -- invoked via rendererRef.current in WiredGlassGarden.tsx
  setHeadline(next: BasinHeadlineSpec): void {
    if (
      this.headline.title === next.title &&
      this.headline.subtitle === next.subtitle &&
      this.headline.lang === next.lang
    ) {
      return
    }
    this.headline = next
    this.needsTextUpload = true
    if (!this.mode.reducedMotion) {
      this.textBlend = 0.25
    }
    this.dirty = true
  }

  markFontsReady(): void {
    if (this.disposed) return
    this.needsTextUpload = true
    this.dirty = true
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    if (this.disposed) return
    const w = Math.max(64, Math.round(cssW))
    const h = Math.max(64, Math.round(cssH))
    const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1
    const effectiveDpr = Math.min(safeDpr, w < 700 ? 1.25 : 1.5)
    const pw = Math.max(64, Math.round(w * effectiveDpr))
    const ph = Math.max(64, Math.round(h * effectiveDpr))

    if (
      this.cssW === w &&
      this.cssH === h &&
      this.pixelW === pw &&
      this.pixelH === ph
    ) {
      return
    }

    this.cssW = w
    this.cssH = h
    this.pixelW = pw
    this.pixelH = ph

    this.offscreenCanvas.width = pw
    this.offscreenCanvas.height = ph
    this.presentCanvas.width = pw
    this.presentCanvas.height = ph

    this.syncRenderTargetSizes()
    this.needsTextUpload = true
    this.dirty = true
  }

  handleContextLost(): void {
    this.foliageGeneration++
    this.releaseFoliageLease()
    this.gpu = null
    this.hasRenderedFrame = false
    this.onWebGLStateChange?.(false)
    if (this.presentCtx && this.presentCanvas.width > 0 && this.presentCanvas.height > 0) {
      this.presentCtx.clearRect(0, 0, this.presentCanvas.width, this.presentCanvas.height)
    }
  }

  handleContextRestored(): void {
    if (this.disposed || !this.glContext || !this.presentCtx) return
    this.initGPUResources()
    if (this.pixelW > 0 && this.pixelH > 0) {
      this.syncRenderTargetSizes()
    }
    this.needsNormalBake = true
    this.needsTextUpload = true
    this.dirty = true
    this.hasRenderedFrame = false
    this.onWebGLStateChange?.(this.gpu !== null)
    this.onNeedsFrame?.()
  }

  private isRenderReady(): boolean {
    return (
      !this.disposed &&
      this.glContext !== null &&
      this.presentCtx !== null &&
      this.gpu !== null &&
      !this.glContext.isLost() &&
      this.pixelW > 0 &&
      this.pixelH > 0
    )
  }

  private advanceTransitions(dt: number, isDocked: boolean, reduced: boolean): boolean {
    if (!reduced) {
      if (!isDocked) {
        this.elapsed += dt * 0.72
      } else if (this.dockedBlend < 0.998) {
        this.elapsed += dt * 0.35 * (1 - this.dockedBlend)
      }
    }

    const targetDark = this.mode.isDark ? 1 : 0
    const targetDocked = isDocked ? 1 : 0
    const lerpAmt = reduced ? 1 : 1 - Math.exp(-8 * dt)
    this.darkBlend += (targetDark - this.darkBlend) * lerpAmt
    this.dockedBlend += (targetDocked - this.dockedBlend) * lerpAmt
    this.textBlend += (1 - this.textBlend) * (reduced ? 1 : 1 - Math.exp(-10 * dt))
    if (Math.abs(targetDark - this.darkBlend) < 0.001) this.darkBlend = targetDark
    if (Math.abs(targetDocked - this.dockedBlend) < 0.001) this.dockedBlend = targetDocked
    if (Math.abs(1 - this.textBlend) < 0.002) this.textBlend = 1

    return (
      this.darkBlend === targetDark &&
      this.dockedBlend === targetDocked &&
      this.textBlend === 1
    )
  }

  private advanceViewParallax(
    dt: number,
    input: GardenFrameInput,
    isDocked: boolean,
    reduced: boolean,
  ): boolean {
    const idleMotion = !reduced && !isDocked
    const ambientX = idleMotion ? Math.sin(this.elapsed * 0.25) * 0.48 : 0
    const ambientY = idleMotion ? Math.sin(this.elapsed * 0.18) * 0.22 : 0
    const usePointer = input.pointerInside && !isDocked
    const targetViewX = usePointer ? (input.pointerNx - 0.5) * 1.25 : ambientX
    const targetViewY = usePointer ? -(input.pointerNy - 0.5) * 0.9 : ambientY
    const viewLerp = reduced ? 1 : 1 - Math.exp(-7.5 * dt)

    this.viewX += (targetViewX - this.viewX) * viewLerp
    this.viewY += (targetViewY - this.viewY) * viewLerp

    const viewSettled =
      Math.abs(targetViewX - this.viewX) < 0.0008 &&
      Math.abs(targetViewY - this.viewY) < 0.0008
    if ((isDocked || reduced) && viewSettled) {
      this.viewX = targetViewX
      this.viewY = targetViewY
    }
    return viewSettled
  }

  private didReducedPointerChange(input: GardenFrameInput, reduced: boolean): boolean {
    if (!reduced) return false
    const changed =
      input.pointerSeq !== this.lastReducedPointerSeq ||
      input.pointerInside !== this.lastReducedPointerInside
    if (changed) {
      this.lastReducedPointerSeq = input.pointerSeq
      this.lastReducedPointerInside = input.pointerInside
    }
    return changed
  }

  /**
   * Executes one simulation + WebGL2 render step and blits onto the visible 2D canvas.
   * Returns false when docked & settled OR reducedMotion & settled so FrameScheduler sleeps at 0 fps.
   */
  stepAndRender(ctx: FrameContext, input: GardenFrameInput): boolean {
    if (!this.isRenderReady() || !this.glContext || !this.gpu) return false

    const dt = Math.min(0.04, Math.max(0.001, ctx.dt))
    const isDocked = this.mode.docked
    const reduced = this.mode.reducedMotion || ctx.reducedMotion
    const blendsSettled = this.advanceTransitions(dt, isDocked, reduced)
    const viewSettled = this.advanceViewParallax(dt, input, isDocked, reduced)
    const reducedPointerChanged = this.didReducedPointerChange(input, reduced)

    const gpu = this.gpu
    if (!gpu.normalRT.isAllocated()) this.syncRenderTargetSizes()

    this.glContext.gl.bindVertexArray(gpu.vao)
    const clarityChanged = gpu.clarityPass.step(dt, input, {
      docked: isDocked,
      reducedMotion: reduced,
    })
    const settled = blendsSettled && viewSettled && gpu.clarityPass.isSettled()
    const activelyAnimating = !isDocked && !reduced

    const needsRepaint =
      activelyAnimating ||
      !settled ||
      this.dirty ||
      this.needsNormalBake ||
      !this.hasRenderedFrame ||
      clarityChanged ||
      reducedPointerChanged

    if (needsRepaint) {
      this.renderFrame(this.glContext.gl, gpu)
      this.dirty = false
      this.hasRenderedFrame = true
    }

    return activelyAnimating || !settled || this.dirty
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.foliageGeneration++
    this.releaseFoliageLease()

    if (this.glContext && this.gpu && !this.glContext.isLost()) {
      const gl = this.glContext.gl
      const gpu = this.gpu
      gpu.clarityPass.dispose()
      gpu.normalProg.dispose()
      gpu.sceneProg.dispose()
      gpu.blurProg.dispose()
      gpu.glassProg.dispose()
      gpu.normalRT.dispose()
      gpu.sceneRT.dispose()
      for (const tier of gpu.blurTiers) {
        tier.h.dispose()
        tier.v.dispose()
      }
      gl.deleteTexture(gpu.farTex)
      gl.deleteTexture(gpu.nearTex)
      gl.deleteTexture(gpu.textTex)
      gl.deleteVertexArray(gpu.vao)
    }

    this.gpu = null
    this.glContext?.dispose()
    this.glContext = null
    this.offscreenCanvas.width = 0
    this.offscreenCanvas.height = 0
    this.textCanvas.width = 0
    this.textCanvas.height = 0
  }

  private initGPUResources(): void {
    if (!this.glContext || this.glContext.isLost()) return
    const gl = this.glContext.gl

    let normalProg: CompiledProgram<(typeof NORMAL_UNIFORMS)[number]> | null = null
    let sceneProg: CompiledProgram<(typeof SCENE_UNIFORMS)[number]> | null = null
    let blurProg: CompiledProgram<(typeof BLUR_UNIFORMS)[number]> | null = null
    let glassProg: CompiledProgram<(typeof GLASS_UNIFORMS)[number]> | null = null
    let clarityPass: ClarityPass | null = null
    let vao: WebGLVertexArrayObject | null = null
    let farTex: WebGLTexture | null = null
    let nearTex: WebGLTexture | null = null
    let textTex: WebGLTexture | null = null

    try {
      normalProg = createProgram(gl, fullscreenVert, normalFrag, NORMAL_UNIFORMS)
      sceneProg = createProgram(gl, fullscreenVert, sceneFrag, SCENE_UNIFORMS, {
        uFar: 0,
        uNear: 1,
      })
      blurProg = createProgram(gl, fullscreenVert, blurFrag, BLUR_UNIFORMS, {
        uSource: 0,
      })
      glassProg = createProgram(gl, fullscreenVert, glassFrag, GLASS_UNIFORMS, {
        uBackground: 0,
        uBlur1: 1,
        uBlur2: 2,
        uBlur3: 3,
        uNormal: 4,
        uClarity: 5,
        uText: 6,
      })
      clarityPass = new ClarityPass(gl, this.glContext.capabilities.r16fRenderable)

      vao = gl.createVertexArray()
      if (!vao) {
        throw new Error('Failed to allocate WebGLVertexArrayObject')
      }

      farTex = createPlaceholderTexture(gl)
      nearTex = createPlaceholderTexture(gl)
      textTex = createPlaceholderTexture(gl)

      // Lazy FBO wrappers: zero GPU memory allocated until first real resize()
      const normalRT = new RenderTarget(gl, { format: 'rgba8' })
      const sceneRT = new RenderTarget(gl, { format: 'rgba8' })
      const blurTiers: [BlurTier, BlurTier, BlurTier] = [
        { h: new RenderTarget(gl), v: new RenderTarget(gl) },
        { h: new RenderTarget(gl), v: new RenderTarget(gl) },
        { h: new RenderTarget(gl), v: new RenderTarget(gl) },
      ]

      this.gpu = {
        vao,
        normalProg,
        sceneProg,
        blurProg,
        glassProg,
        normalRT,
        sceneRT,
        blurTiers,
        farTex,
        nearTex,
        textTex,
        clarityPass,
      }

      this.loadFoliageAtlas()
    } catch {
      clarityPass?.dispose()
      normalProg?.dispose()
      sceneProg?.dispose()
      blurProg?.dispose()
      glassProg?.dispose()
      if (farTex) gl.deleteTexture(farTex)
      if (nearTex) gl.deleteTexture(nearTex)
      if (textTex) gl.deleteTexture(textTex)
      if (vao) gl.deleteVertexArray(vao)
      this.gpu = null
    }
  }

  private loadFoliageAtlas(): void {
    this.releaseFoliageLease()
    const generation = ++this.foliageGeneration
    const lease = acquireFoliageAtlas()
    this.foliageLease = lease

    void lease.promise
      .then((atlas: FoliageAtlas) => {
        if (
          this.disposed ||
          generation !== this.foliageGeneration ||
          !this.glContext ||
          this.glContext.isLost() ||
          !this.gpu
        ) {
          lease.release()
          return
        }

        const gl = this.glContext.gl
        uploadLayerTexture(gl, this.gpu.farTex, atlas.far, atlas.preFlipped)
        uploadLayerTexture(gl, this.gpu.nearTex, atlas.near, atlas.preFlipped)

        // Release lease after GPU upload so temporary bitmaps/canvases free after StrictMode grace
        this.releaseFoliageLease()
        this.dirty = true
        this.onNeedsFrame?.()
      })
      .catch(() => {
        this.releaseFoliageLease()
      })
  }

  private releaseFoliageLease(): void {
    if (this.foliageLease) {
      this.foliageLease.release()
      this.foliageLease = null
    }
  }

  private syncRenderTargetSizes(): void {
    if (
      !this.gpu ||
      !this.glContext ||
      this.glContext.isLost() ||
      this.pixelW <= 0 ||
      this.pixelH <= 0
    ) {
      return
    }

    const pw = this.pixelW
    const ph = this.pixelH
    const normScale = Math.min(1, 1280 / Math.max(pw, ph))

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

    this.gpu.clarityPass.ensureInitialized()
    this.needsNormalBake = true
  }

  private renderFrame(gl: WebGL2RenderingContext, gpu: GPUResources): void {
    const aspect = this.cssW / Math.max(1, this.cssH)

    // Pass 1 (cached on resize): Smooth-Voronoi micro-pebble normal map
    if (this.needsNormalBake) {
      this.needsNormalBake = false
      gpu.normalRT.bind()
      gpu.normalProg.use()
      gl.uniform1f(gpu.normalProg.uniforms.uAspect, aspect)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    // Re-rasterize & upload embedded conservatory glass typography only on text/size/font changes
    if (this.needsTextUpload && this.pixelW > 0 && this.pixelH > 0) {
      this.needsTextUpload = false
      paintBasinHeadlineCanvas(
        this.textCanvas,
        this.pixelW,
        this.pixelH,
        this.cssW,
        this.cssH,
        this.headline,
      )
      uploadLayerTexture(gl, gpu.textTex, this.textCanvas, false)
    }

    // Pass 2: Sunlit / moonlit conservatory lighting + swaying foliage + optical depth
    gpu.sceneRT.bind()
    gpu.sceneProg.use()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, gpu.farTex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, gpu.nearTex)
    gl.uniform2f(gpu.sceneProg.uniforms.uView, this.viewX, this.viewY)
    gl.uniform1f(gpu.sceneProg.uniforms.uAspect, aspect)
    gl.uniform1f(gpu.sceneProg.uniforms.uTime, this.elapsed)
    gl.uniform1f(gpu.sceneProg.uniforms.uDark, this.darkBlend)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // Pass 3: 3-tier separable 5-tap Gaussian blur pyramid
    gpu.blurProg.use()
    let srcTex = gpu.sceneRT.texture
    let srcW = gpu.sceneRT.width
    for (const tier of gpu.blurTiers) {
      if (!srcTex) break
      tier.h.bind()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, srcTex)
      gl.uniform2f(gpu.blurProg.uniforms.uStep, 1 / srcW, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      tier.v.bind()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tier.h.texture)
      gl.uniform2f(gpu.blurProg.uniforms.uStep, 0, 1 / tier.h.height)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      srcTex = tier.v.texture
      srcW = tier.v.width
    }

    // Pass 4: Wired hammered glass composite + GGX specular + GPU clarity lens
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.pixelW, this.pixelH)
    gpu.glassProg.use()

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, gpu.sceneRT.texture)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, gpu.blurTiers[0].v.texture)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, gpu.blurTiers[1].v.texture)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, gpu.blurTiers[2].v.texture)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, gpu.normalRT.texture)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, gpu.clarityPass.texture)
    gl.activeTexture(gl.TEXTURE6)
    gl.bindTexture(gl.TEXTURE_2D, gpu.textTex)

    const headlineFade = Math.max(0, 1 - this.dockedBlend * 2.2) * this.textBlend
    gl.uniform2f(gpu.glassProg.uniforms.uResolution, this.pixelW, this.pixelH)
    gl.uniform2f(gpu.glassProg.uniforms.uView, this.viewX, this.viewY)
    gl.uniform1f(gpu.glassProg.uniforms.uDark, this.darkBlend)
    gl.uniform1f(gpu.glassProg.uniforms.uDocked, this.dockedBlend)
    gl.uniform1f(gpu.glassProg.uniforms.uTextAlpha, headlineFade)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // Single blit from preserveDrawingBuffer:false offscreen GL canvas to persistent 2D canvas
    if (this.presentCtx) {
      this.presentCtx.globalCompositeOperation = 'copy'
      this.presentCtx.drawImage(this.offscreenCanvas, 0, 0)
    }
  }
}
