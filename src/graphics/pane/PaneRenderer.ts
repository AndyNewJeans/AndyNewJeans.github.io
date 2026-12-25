import type { FrameContext, PaneFrameInput } from '@/engine/types'
import { GPUAllocationError, createWebGL2Context, type ManagedGLContext } from '@/graphics/gl'
import type { BasinHeadlineSpec } from './basinTextTexture'
import { PaneMotion, type PaneRenderMode } from './paneMotion'
import { PanePass, type PaneSize } from './PanePass'

interface PaneRendererOptions {
  readonly initialMode?: Partial<PaneRenderMode>
  readonly initialHeadline?: BasinHeadlineSpec
  readonly onNeedsFrame?: () => void
  readonly onWebGLStateChange?: (active: boolean) => void
}

function paneSize(width: number, height: number, dpr: number): PaneSize {
  const cssW = Math.max(64, Math.round(width))
  const cssH = Math.max(64, Math.round(height))
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1
  const scale = Math.min(safeDpr, cssW < 700 ? 1.25 : 1.5)
  return {
    cssW, cssH,
    pixelW: Math.max(64, Math.round(cssW * scale)),
    pixelH: Math.max(64, Math.round(cssH * scale)),
  }
}

const defaultMode: PaneRenderMode = {
  isDark: false, docked: false, reducedMotion: false, compact: false, basinRadius: 26,
}

// The visible 2D canvas persists across frames. A context can temporarily
// lose its pass, but a missing context means the renderer has stopped.
export class PaneRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly present: CanvasRenderingContext2D | null
  private readonly options: PaneRendererOptions
  private readonly motion: PaneMotion
  private context: ManagedGLContext | null
  private pass: PanePass | null = null
  private size: PaneSize | null = null
  private headline: BasinHeadlineSpec
  private uploadText = true
  private dirty = true
  private visible: boolean | null = null

  constructor(canvas: HTMLCanvasElement, options: PaneRendererOptions = {}) {
    this.canvas = canvas
    this.options = options
    this.motion = new PaneMotion({ ...defaultMode, ...options.initialMode })
    this.headline = options.initialHeadline ?? { title: '', subtitle: '', lang: 'en' }
    this.context = createWebGL2Context(document.createElement('canvas'), {
      onContextLost: () => this.contextLost(),
      onContextRestored: () => {
        if (this.initialize()) this.options.onNeedsFrame?.()
      },
    })
    this.present = this.context ? canvas.getContext('2d') : null
    if (!this.present) {
      this.hide()
      this.dispose()
      return
    }
    this.initialize()
  }

  isSupported() { return this.context !== null }

  setMode(mode: PaneRenderMode) {
    if (!this.context) return
    if (mode.compact !== this.motion.mode.compact) this.uploadText = true
    this.motion.mode = mode
    this.dirty = true
  }

  setHeadline(next: BasinHeadlineSpec) {
    const prev = this.headline
    if (prev.title === next.title && prev.subtitle === next.subtitle && prev.lang === next.lang) return
    this.headline = next
    this.motion.changeHeadline()
    this.uploadText = true
  }

  markFontsReady() { this.uploadText = true }

  resize(width: number, height: number, dpr: number) {
    if (!this.context) return
    const next = paneSize(width, height, dpr)
    const prev = this.size
    if (prev && prev.cssW === next.cssW && prev.cssH === next.cssH &&
        prev.pixelW === next.pixelW && prev.pixelH === next.pixelH) return
    this.size = next
    for (const surface of [this.canvas, this.context.canvas]) {
      surface.width = next.pixelW
      surface.height = next.pixelH
    }
    this.uploadText = true
    try {
      this.pass?.resize(next)
    } catch (error) {
      this.handleFailure(error)
    }
  }

  stepAndRender(frame: FrameContext, input: PaneFrameInput): boolean {
    const { context, present, size } = this
    if (!this.pass || !size || !context || !present || context.isLost()) return false

    if (!this.needsDraw(frame, input)) return false
    try {
      if (this.uploadText) this.pass.uploadText(size, this.headline, this.motion.mode.compact)
      this.pass.draw(size, this.motion, input)
      return this.presentFrame(context, present)
    } catch (error) {
      this.handleFailure(error)
      return false
    }
  }

  private presentFrame(context: ManagedGLContext, present: CanvasRenderingContext2D) {
    if (context.isLost()) {
      this.contextLost()
      return false
    }
    present.globalCompositeOperation = 'copy'
    present.drawImage(context.canvas, 0, 0)
    this.dirty = this.uploadText = false
    this.report(true)
    return this.motion.animating
  }

  dispose() {
    if (!this.context) return
    if (!this.context.isLost()) this.pass?.dispose()
    this.pass = null
    this.context.dispose()
    this.context.canvas.width = this.context.canvas.height = 0
    this.context = null
  }

  private needsDraw(frame: FrameContext, input: PaneFrameInput) {
    // Advance even when an upload is already pending so the first draw uses the current pose.
    return this.motion.step(frame, input) || this.dirty || this.uploadText
  }

  private initialize(): boolean {
    if (!this.context || this.context.isLost()) return false
    try {
      this.pass = new PanePass(this.context.gl)
      if (this.size) this.pass.resize(this.size)
      this.uploadText = true
      return true
    } catch (error) {
      this.handleFailure(error)
      return false
    }
  }

  private contextLost() {
    // WebGL invalidates all handles on loss. Never delete them on the next context.
    this.pass = null
    this.motion.entry = 1
    this.hide()
  }

  private handleFailure(error: unknown) {
    if (!(error instanceof GPUAllocationError)) {
      this.dispose()
      throw error
    }
    if (this.context?.isLost()) {
      this.contextLost()
      return
    }
    this.hide()
    this.dispose()
  }

  private hide() {
    this.present?.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.report(false)
  }

  private report(visible: boolean) {
    if (this.visible === visible) return
    this.visible = visible
    this.options.onWebGLStateChange?.(visible)
  }
}
