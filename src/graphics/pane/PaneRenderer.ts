import type { FrameContext, PaneFrameInput } from '@/engine/types'
import {
  GPUAllocationError,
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
import { WaterPass } from './waterPass'
import { createFoliage } from './foliage'
import blurFrag from './shaders/blur.frag?raw'
import fullscreenVert from './shaders/fullscreen.vert?raw'
import glassFrag from './shaders/glass.frag?raw'
import normalFrag from './shaders/normal.frag?raw'
import sceneFrag from './shaders/scene.frag?raw'

const DEFAULT_BASIN_RADIUS_PX = 26
const GREETING_ENTRY_MS = 1400
const CANOPY_SPEED = 0.72
const CANOPY_INTERVAL = CANOPY_SPEED / 20

export interface PaneRenderMode {
  readonly isDark: boolean
  readonly docked: boolean
  readonly reducedMotion: boolean
  readonly compact: boolean
  readonly basinRadius: number
}

export interface PaneRendererOptions {
  readonly initialMode?: Partial<PaneRenderMode>
  readonly initialHeadline?: BasinHeadlineSpec
  readonly onNeedsFrame?: () => void
  readonly onWebGLStateChange?: (active: boolean) => void
}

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
  readonly blurTiers: readonly [BlurTier, BlurTier, BlurTier, BlurTier]
  readonly foliage: ReturnType<typeof createFoliage>
  readonly textTex: WebGLTexture
  readonly waterPass: WaterPass
}

const TRANSPARENT_PIXEL = new Uint8Array([0, 0, 0, 0])

function createPlaceholderTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()
  if (!tex) {
    throw new GPUAllocationError('Failed to allocate placeholder WebGLTexture')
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

function uploadTextTexture(
  gl: WebGL2RenderingContext,
  tex: WebGLTexture,
  source: HTMLCanvasElement,
): void {
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
  gl.bindTexture(gl.TEXTURE_2D, null)
}

export class PaneRenderer {
  private readonly presentCanvas: HTMLCanvasElement
  private readonly presentCtx: CanvasRenderingContext2D | null
  private readonly offscreenCanvas: HTMLCanvasElement
  private readonly textCanvas: HTMLCanvasElement
  private readonly onNeedsFrame: (() => void) | undefined
  private readonly onWebGLStateChange: ((active: boolean) => void) | undefined

  private glContext: ManagedGLContext | null = null
  private gpu: GPUResources | null = null

  private mode: PaneRenderMode
  private headline: BasinHeadlineSpec
  private cssW = 0
  private cssH = 0
  private pixelW = 0
  private pixelH = 0

  private needsNormalBake = true
  private needsTextUpload = true
  private dirty = true
  private hasRenderedFrame = false
  private degraded = false
  private disposed = false
  private lastReportedWebGLActive: boolean | null = null

  // The canopy moves much more slowly than the rain. Its textures and
  // blur pyramid are reusable between updates, including on fast displays.
  private lastCanopyFrame = -1
  private lastCanopyDark = -1
  private elapsed = 0
  private darkBlend: number
  private dockedBlend: number
  private textBlend = 1
  private lineBreaks: [number, number, number] = [-1, -1, -1]
  private entryStart: number | null = null
  private entryProgress: number

  constructor(
    presentCanvas: HTMLCanvasElement,
    options: PaneRendererOptions = {},
  ) {
    this.presentCanvas = presentCanvas
    this.onNeedsFrame = options.onNeedsFrame
    this.onWebGLStateChange = options.onWebGLStateChange
    const initial = options.initialMode
    this.mode = {
      isDark: initial?.isDark ?? false,
      docked: initial?.docked ?? false,
      reducedMotion: initial?.reducedMotion ?? false,
      compact: initial?.compact ?? false,
      basinRadius: initial?.basinRadius ?? DEFAULT_BASIN_RADIUS_PX,
    }
    this.headline = options.initialHeadline ?? {
      title: '',
      subtitle: '',
      lang: 'en',
    }
    this.darkBlend = this.mode.isDark ? 1 : 0
    this.dockedBlend = this.mode.docked ? 1 : 0
    this.entryProgress = this.mode.docked || this.mode.reducedMotion ? 1 : 0

    this.offscreenCanvas = document.createElement('canvas')
    this.textCanvas = document.createElement('canvas')
    this.glContext = createWebGL2Context(this.offscreenCanvas, {
      onContextLost: () => this.handleContextLost(),
      onContextRestored: () => this.handleContextRestored(),
    })

    // Only acquire the 2D presentation context if WebGL2 initialized, preserving
    // the CSS conservatory gradient fallback when WebGL2 is unavailable.
    this.presentCtx = this.glContext ? presentCanvas.getContext('2d') : null

    if (!this.glContext || !this.presentCtx) {
      this.failToFallback()
      return
    }

    try {
      this.initGPUResources()
    } catch (error) {
      if (error instanceof GPUAllocationError) {
        this.failToFallback()
        return
      }
      this.glContext.dispose()
      this.glContext = null
      throw error
    }
  }

  isSupported(): boolean {
    return (
      !this.disposed &&
      !this.degraded &&
      this.glContext !== null &&
      this.presentCtx !== null
    )
  }

  setMode(nextMode: PaneRenderMode): void {
    if (this.disposed || this.degraded) return
    const compactChanged = this.mode.compact !== nextMode.compact
    const radiusChanged = this.mode.basinRadius !== nextMode.basinRadius
    if (
      this.mode.isDark === nextMode.isDark &&
      this.mode.docked === nextMode.docked &&
      this.mode.reducedMotion === nextMode.reducedMotion &&
      !compactChanged &&
      !radiusChanged
    ) {
      return
    }
    this.mode = {
      isDark: nextMode.isDark,
      docked: nextMode.docked,
      reducedMotion: nextMode.reducedMotion,
      compact: nextMode.compact,
      basinRadius: nextMode.basinRadius,
    }
    if (compactChanged) {
      this.needsTextUpload = true
    }
    this.dirty = true
  }

  setHeadline(next: BasinHeadlineSpec): void {
    if (this.disposed || this.degraded) return
    if (
      this.headline.title === next.title &&
      this.headline.subtitle === next.subtitle &&
      this.headline.lang === next.lang
    ) {
      return
    }
    this.headline = next
    this.entryProgress = 1
    this.needsTextUpload = true
    if (!this.mode.reducedMotion) {
      this.textBlend = 0.25
    }
    this.dirty = true
  }

  markFontsReady(): void {
    if (this.disposed || this.degraded) return
    this.needsTextUpload = true
    this.dirty = true
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    if (this.disposed || this.degraded) return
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

    this.needsTextUpload = true
    this.dirty = true

    try {
      this.syncRenderTargetSizes()
    } catch (error) {
      if (error instanceof GPUAllocationError) {
        this.handleExpectedGPUFailure()
        return
      }
      throw error
    }
  }

  handleContextLost(): void {
    if (this.disposed || this.degraded) return
    this.entryProgress = 1
    this.releaseGPUResources({ skipGLDelete: true })
    this.hasRenderedFrame = false
    this.clearPresentCanvas()
    this.reportWebGLState(false)
  }

  handleContextRestored(): void {
    if (this.disposed || this.degraded || !this.glContext || !this.presentCtx) return
    if (this.glContext.isLost()) return

    try {
      this.releaseGPUResources({ skipGLDelete: true })
      this.initGPUResources()
      if (this.pixelW > 0 && this.pixelH > 0) {
        this.syncRenderTargetSizes()
      }
    } catch (error) {
      if (error instanceof GPUAllocationError) {
        this.failToFallback()
        return
      }
      throw error
    }

    this.needsNormalBake = true
    this.needsTextUpload = true
    this.dirty = true
    this.hasRenderedFrame = false
    this.onNeedsFrame?.()
  }

  private isRenderReady(): boolean {
    return (
      !this.disposed &&
      !this.degraded &&
      this.glContext !== null &&
      this.presentCtx !== null &&
      this.gpu !== null &&
      !this.glContext.isLost() &&
      this.pixelW > 0 &&
      this.pixelH > 0
    )
  }

  private reportWebGLState(active: boolean): void {
    if (this.lastReportedWebGLActive === active) return
    this.lastReportedWebGLActive = active
    this.onWebGLStateChange?.(active)
  }

  private clearPresentCanvas(): void {
    if (
      this.presentCtx &&
      this.presentCanvas.width > 0 &&
      this.presentCanvas.height > 0
    ) {
      this.presentCtx.clearRect(
        0,
        0,
        this.presentCanvas.width,
        this.presentCanvas.height,
      )
    }
  }

  private releaseScratchCanvases(): void {
    this.offscreenCanvas.width = 0
    this.offscreenCanvas.height = 0
    this.textCanvas.width = 0
    this.textCanvas.height = 0
  }

  private releaseGPUResources(options: { readonly skipGLDelete?: boolean } = {}): void {
    const gpu = this.gpu
    this.gpu = null
    if (!gpu) return

    const glContext = this.glContext
    if (options.skipGLDelete === true || glContext === null || glContext.isLost()) {
      return
    }

    const gl = glContext.gl
    gpu.waterPass.dispose()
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
    gpu.foliage.dispose()
    gl.deleteTexture(gpu.textTex)
    gl.deleteVertexArray(gpu.vao)
  }

  private handleExpectedGPUFailure(): void {
    if (this.glContext?.isLost()) {
      this.handleContextLost()
      return
    }
    this.failToFallback()
  }

  private failToFallback(): void {
    if (this.degraded) return
    this.degraded = true
    this.hasRenderedFrame = false
    this.dirty = false
    this.releaseGPUResources()
    this.glContext?.dispose()
    this.glContext = null
    this.clearPresentCanvas()
    this.releaseScratchCanvases()
    this.reportWebGLState(false)
  }

  private advanceTransitions(dt: number, isDocked: boolean, reduced: boolean): boolean {
    if (!reduced) {
      if (!isDocked) {
        this.elapsed += dt * CANOPY_SPEED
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

  /**
   * Executes one simulation + WebGL2 render step and blits onto the visible 2D canvas.
   * Returns false when docked & settled OR reducedMotion & settled so FrameScheduler sleeps at 0 fps.
   */
  stepAndRender(ctx: FrameContext, input: PaneFrameInput): boolean {
    if (!this.isRenderReady() || !this.glContext || !this.gpu) return false

    const dt = Math.min(0.04, Math.max(0.001, ctx.dt))
    const isDocked = this.mode.docked
    const reduced = this.mode.reducedMotion || ctx.reducedMotion
    if (this.entryProgress < 1) {
      this.entryStart ??= ctx.now
      this.entryProgress = isDocked || reduced
        ? 1
        : Math.min(1, (ctx.now - this.entryStart) / GREETING_ENTRY_MS)
    }
    const blendsSettled = this.advanceTransitions(dt, isDocked, reduced)

    const gpu = this.gpu
    const gl = this.glContext.gl

    try {
      if (!gpu.normalRT.isAllocated() || !gpu.sceneRT.isAllocated()) {
        this.syncRenderTargetSizes()
      }

      gl.bindVertexArray(gpu.vao)
      const activelyAnimating = !isDocked && !reduced
      gpu.waterPass.step(dt, input, activelyAnimating)

      const needsRepaint =
        activelyAnimating ||
        !blendsSettled ||
        this.dirty ||
        this.needsNormalBake ||
        !this.hasRenderedFrame

      if (needsRepaint) {
        const presented = this.renderFrame(gl, gpu)
        if (!presented) {
          this.handleContextLost()
          return false
        }
        this.dirty = false
        this.hasRenderedFrame = true
        this.reportWebGLState(true)
      }

      return activelyAnimating || !blendsSettled || this.dirty
    } catch (error) {
      if (error instanceof GPUAllocationError) {
        this.handleExpectedGPUFailure()
        return false
      }
      throw error
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.hasRenderedFrame = false
    this.dirty = false
    this.releaseGPUResources()
    this.glContext?.dispose()
    this.glContext = null
    this.releaseScratchCanvases()
  }

  private initGPUResources(): void {
    if (!this.glContext || this.glContext.isLost()) return
    const gl = this.glContext.gl

    let normalProg: CompiledProgram<(typeof NORMAL_UNIFORMS)[number]> | null = null
    let sceneProg: CompiledProgram<(typeof SCENE_UNIFORMS)[number]> | null = null
    let blurProg: CompiledProgram<(typeof BLUR_UNIFORMS)[number]> | null = null
    let glassProg: CompiledProgram<(typeof GLASS_UNIFORMS)[number]> | null = null
    let waterPass: WaterPass | null = null
    let vao: WebGLVertexArrayObject | null = null
    let foliage: ReturnType<typeof createFoliage> | null = null
    let textTex: WebGLTexture | null = null

    try {
      normalProg = createProgram(gl, fullscreenVert, normalFrag, NORMAL_UNIFORMS)
      sceneProg = createProgram(gl, fullscreenVert, sceneFrag, SCENE_UNIFORMS)
      blurProg = createProgram(gl, fullscreenVert, blurFrag, BLUR_UNIFORMS, {
        uSource: 0,
      })
      glassProg = createProgram(gl, fullscreenVert, glassFrag, GLASS_UNIFORMS, {
        uBackground: 0,
        uBlur1: 1,
        uBlur2: 2,
        uBlur3: 3,
        uBlur4: 5,
        uNormal: 4,
        uText: 6,
        uRain: 7,
      })
      waterPass = new WaterPass(gl)

      vao = gl.createVertexArray()
      if (!vao) {
        throw new GPUAllocationError('Failed to allocate WebGLVertexArrayObject')
      }

      foliage = createFoliage(gl)
      textTex = createPlaceholderTexture(gl)

      // Lazy FBO wrappers: zero GPU memory allocated until first real resize()
      const normalRT = new RenderTarget(gl)
      const sceneRT = new RenderTarget(gl, { depth: true })
      const blurTiers: [BlurTier, BlurTier, BlurTier, BlurTier] = [
        { h: new RenderTarget(gl), v: new RenderTarget(gl) },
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
        foliage,
        textTex,
        waterPass,
      }
    } catch (error) {
      waterPass?.dispose()
      normalProg?.dispose()
      sceneProg?.dispose()
      blurProg?.dispose()
      glassProg?.dispose()
      foliage?.dispose()
      if (textTex) gl.deleteTexture(textTex)
      if (vao) gl.deleteVertexArray(vao)
      this.gpu = null
      throw error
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

    this.gpu.waterPass.resize(this.cssW, this.cssH)
    this.needsNormalBake = true
  }

  private renderCanopy(gl: WebGL2RenderingContext, gpu: GPUResources, aspect: number) {
    // The forest sits behind the leaves at the maximum optical depth.
    gpu.sceneRT.bind()
    gpu.sceneProg.use()
    gl.uniform1f(gpu.sceneProg.uniforms.uTime, this.elapsed)
    gl.uniform1f(gpu.sceneProg.uniforms.uDark, this.darkBlend)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gpu.foliage.draw(aspect, this.elapsed, this.darkBlend)
    gl.bindVertexArray(gpu.vao)

    // Each successive blur tier halves both dimensions.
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
  }

  private renderFrame(gl: WebGL2RenderingContext, gpu: GPUResources): boolean {
    const aspect = this.cssW / Math.max(1, this.cssH)

    // Bake slopes, height, and curvature once per size.
    const resized = this.needsNormalBake
    if (resized) {
      this.needsNormalBake = false
      gpu.normalRT.bind()
      gpu.normalProg.use()
      gl.uniform1f(gpu.normalProg.uniforms.uAspect, aspect)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    // Re-rasterize & upload embedded conservatory glass typography only on text/size/font changes
    if (this.needsTextUpload && this.pixelW > 0 && this.pixelH > 0) {
      this.needsTextUpload = false
      this.lineBreaks = paintBasinHeadlineCanvas(
        this.textCanvas,
        this.pixelW,
        this.pixelH,
        this.cssW,
        this.cssH,
        this.headline,
        this.mode.compact,
      )
      uploadTextTexture(gl, gpu.textTex, this.textCanvas)
    }

    const canopyFrame = Math.floor(this.elapsed / CANOPY_INTERVAL)
    if (resized || this.lastCanopyDark !== this.darkBlend || canopyFrame !== this.lastCanopyFrame) {
      this.renderCanopy(gl, gpu, aspect)
      this.lastCanopyFrame = canopyFrame
      this.lastCanopyDark = this.darkBlend
    }

    // Build the rain surface before lighting and refracting the pane.
    const rain = gpu.waterPass.renderRain(this.pixelW, this.pixelH)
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
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, gpu.blurTiers[3].v.texture)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, gpu.normalRT.texture)
    gl.activeTexture(gl.TEXTURE6)
    gl.bindTexture(gl.TEXTURE_2D, gpu.textTex)
    gl.activeTexture(gl.TEXTURE7)
    gl.bindTexture(gl.TEXTURE_2D, rain)

    const headlineFade = Math.max(0, 1 - this.dockedBlend * 2.2) * this.textBlend
    gl.uniform2f(gpu.glassProg.uniforms.uResolution, this.pixelW, this.pixelH)
    gl.uniform1f(gpu.glassProg.uniforms.uRadius, this.mode.basinRadius)
    gl.uniform1f(gpu.glassProg.uniforms.uDark, this.darkBlend)
    gl.uniform2f(gpu.glassProg.uniforms.uSize, this.cssW, this.cssH)
    gl.uniform1f(gpu.glassProg.uniforms.uTextAlpha, headlineFade)
    gl.uniform4f(gpu.glassProg.uniforms.uTextEntry, ...this.lineBreaks, this.entryProgress)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    if (this.glContext?.isLost() || !this.presentCtx) {
      return false
    }

    // Single blit from preserveDrawingBuffer:false offscreen GL canvas to persistent 2D canvas
    this.presentCtx.globalCompositeOperation = 'copy'
    this.presentCtx.drawImage(this.offscreenCanvas, 0, 0)
    return true
  }
}
