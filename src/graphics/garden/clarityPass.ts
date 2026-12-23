import type { GardenFrameInput } from '@/engine/types'
import {
  PingPongTarget,
  createProgram,
  type CompiledProgram,
} from '@/graphics/gl'
import clarityFrag from './shaders/clarity.frag?raw'
import fullscreenVert from './shaders/fullscreen.vert?raw'

export const CLARITY_WIDTH = 256
export const CLARITY_HEIGHT = 160
export const CLARITY_DECAY_RATE = 0.15
export const MAX_CLARITY_EMITTERS = 8

const CLARITY_DOCKED_DECAY_RATE = 4.5
const CLARITY_REDUCED_DECAY_RATE = 4.8
const CLARITY_EPSILON = 0.002
const RGBA8_FIXED_STEP = 1 / 60

const CLARITY_UNIFORMS = [
  'uPrev',
  'uSize',
  'uDecay',
  'uMinSub',
  'uPointerMode',
  'uPointerPrev',
  'uPointerCur',
  'uPointerAlpha',
  'uToyCount',
  'uToyRects',
  'uToyAlphas',
] as const

type ClarityUniform = (typeof CLARITY_UNIFORMS)[number]

export interface ClarityStepMode {
  readonly docked: boolean
  readonly reducedMotion: boolean
}

/**
 * Frame-rate-independent exponential clarity retention factor.
 * Over 1 second at any refresh rate (60Hz, 120Hz, 144Hz),
 * computeClarityDecay(1 / hz) ** hz === Math.exp(-rate).
 */
export function computeClarityDecay(
  dt: number,
  rate: number = CLARITY_DECAY_RATE,
): number {
  if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(rate) || rate <= 0) {
    return 1
  }
  return Math.exp(-rate * dt)
}

export class ClarityPass {
  private readonly gl: WebGL2RenderingContext
  private readonly useR16F: boolean
  private readonly program: CompiledProgram<ClarityUniform>
  private readonly targets: PingPongTarget
  private readonly toyRects = new Float32Array(MAX_CLARITY_EMITTERS * 4)
  private readonly toyAlphas = new Float32Array(MAX_CLARITY_EMITTERS)

  private lastPointerSeq = 0
  private maxEnergy = 0
  private settled = true
  private rgba8Accum = 0
  private rgba8Ticks = 0
  private disposed = false

  constructor(gl: WebGL2RenderingContext, r16fRenderable: boolean) {
    this.gl = gl
    this.useR16F = r16fRenderable
    this.program = createProgram(gl, fullscreenVert, clarityFrag, CLARITY_UNIFORMS, {
      uPrev: 0,
    })
    this.targets = new PingPongTarget(gl, {
      format: r16fRenderable ? 'r16f' : 'rgba8',
      filter: 'linear',
    })
  }

  get texture(): WebGLTexture | null {
    return this.targets.read.texture
  }

  isUsingFloatFormat(): boolean {
    return this.useR16F
  }

  isSettled(): boolean {
    return this.settled
  }

  ensureInitialized(): void {
    if (this.disposed) return
    if (!this.targets.isAllocated()) {
      this.targets.ensureSize(CLARITY_WIDTH, CLARITY_HEIGHT)
      this.settled = true
      this.maxEnergy = 0
    }
  }

  reset(): void {
    if (this.disposed) return
    if (this.targets.isAllocated()) {
      this.targets.clearAll()
    }
    this.maxEnergy = 0
    this.settled = true
    this.rgba8Accum = 0
    this.rgba8Ticks = 0
  }

  step(dt: number, input: GardenFrameInput, mode: ClarityStepMode): boolean {
    if (this.disposed) return false
    this.ensureInitialized()
    const readTex = this.targets.read.texture
    if (!readTex) return false

    const safeDt = Math.min(0.04, Math.max(0.001, dt))
    const frameScale = Math.min(1.5, safeDt * 60)

    const pointerMoved = input.pointerSeq !== this.lastPointerSeq
    if (pointerMoved) {
      this.lastPointerSeq = input.pointerSeq
    }

    let pointerMode = 0
    let pointerAlpha = 0
    let toyCount = 0
    let maxToyAlpha = 0

    if (!mode.docked && !mode.reducedMotion) {
      if (input.pointerInside && pointerMoved) {
        pointerMode = 2
        pointerAlpha = 0.5
      } else if (input.pointerInside) {
        pointerMode = 1
        pointerAlpha = 0.13 * frameScale
      }

      const toys = input.toys
      const len = toys.length
      for (let i = 0; i < len && toyCount < MAX_CLARITY_EMITTERS; i++) {
        const toy = toys[i]
        if (!toy.dragging && !toy.clarityAura) continue

        const scale = toy.dragging ? 1.45 : toy.clarityAura!.scale
        const baseAlpha = toy.dragging ? 0.78 : toy.clarityAura!.idleAlpha
        const alpha = baseAlpha * frameScale
        if (alpha <= 0) continue

        const rx = Math.max(12, toy.rx * CLARITY_WIDTH * scale)
        const ry = Math.max(12, toy.ry * CLARITY_HEIGHT * scale)
        const cx = toy.nx * CLARITY_WIDTH
        const cy = (1 - toy.ny) * CLARITY_HEIGHT

        const base = toyCount * 4
        this.toyRects[base] = cx
        this.toyRects[base + 1] = cy
        this.toyRects[base + 2] = rx
        this.toyRects[base + 3] = ry
        this.toyAlphas[toyCount] = alpha
        if (alpha > maxToyAlpha) maxToyAlpha = alpha
        toyCount++
      }
    }

    const hasInput = pointerMode !== 0 || toyCount > 0
    if (this.settled && !hasInput) {
      return false
    }

    const decayRate = mode.reducedMotion
      ? CLARITY_REDUCED_DECAY_RATE
      : mode.docked
        ? CLARITY_DOCKED_DECAY_RATE
        : CLARITY_DECAY_RATE

    let decay = 1
    let minSub = 0

    if (this.useR16F) {
      decay = computeClarityDecay(safeDt, decayRate)
      minSub = 0
    } else {
      this.rgba8Accum += safeDt
      if (this.rgba8Accum >= RGBA8_FIXED_STEP) {
        const steps = Math.min(6, Math.floor(this.rgba8Accum / RGBA8_FIXED_STEP))
        this.rgba8Accum -= steps * RGBA8_FIXED_STEP
        this.rgba8Ticks += steps
        decay = computeClarityDecay(steps * RGBA8_FIXED_STEP, decayRate)
        if (mode.docked || mode.reducedMotion) {
          minSub = (steps * 2) / 255
        } else if (this.rgba8Ticks % 4 === 0) {
          minSub = 1 / 255
        }
      }
    }

    this.maxEnergy = Math.max(0, this.maxEnergy * decay - minSub)
    if (pointerMode === 2) {
      this.maxEnergy = 1
    } else if (pointerMode === 1) {
      this.maxEnergy = Math.min(1, this.maxEnergy + pointerAlpha)
    }
    if (maxToyAlpha > 0) {
      this.maxEnergy = Math.min(1, this.maxEnergy + maxToyAlpha)
    }

    if (!hasInput && this.maxEnergy < CLARITY_EPSILON) {
      this.targets.clearAll()
      this.maxEnergy = 0
      this.settled = true
      this.rgba8Accum = 0
      return true
    }

    this.settled = false

    // On RGBA8 between 60Hz accumulator ticks with no active strokes, skip redundant pass
    if (!hasInput && decay === 1 && minSub === 0) {
      return false
    }

    const gl = this.gl
    const u = this.program.uniforms

    this.targets.write.bind()
    this.program.use()

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, readTex)

    gl.uniform2f(u.uSize, CLARITY_WIDTH, CLARITY_HEIGHT)
    gl.uniform1f(u.uDecay, decay)
    gl.uniform1f(u.uMinSub, minSub)
    gl.uniform1i(u.uPointerMode, pointerMode)
    gl.uniform2f(
      u.uPointerPrev,
      input.prevPointerNx * CLARITY_WIDTH,
      (1 - input.prevPointerNy) * CLARITY_HEIGHT,
    )
    gl.uniform2f(
      u.uPointerCur,
      input.pointerNx * CLARITY_WIDTH,
      (1 - input.pointerNy) * CLARITY_HEIGHT,
    )
    gl.uniform1f(u.uPointerAlpha, pointerAlpha)
    gl.uniform1i(u.uToyCount, toyCount)
    if (toyCount > 0) {
      gl.uniform4fv(u.uToyRects, this.toyRects)
      gl.uniform1fv(u.uToyAlphas, this.toyAlphas)
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.targets.swap()

    return true
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.targets.dispose()
    this.program.dispose()
  }
}
