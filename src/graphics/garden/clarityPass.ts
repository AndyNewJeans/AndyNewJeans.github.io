import type { GardenFrameInput } from '@/engine/types'
import {
  PingPongTarget,
  createProgram,
  type CompiledProgram,
} from '@/graphics/gl'
import clarityFrag from './shaders/clarity.frag?raw'
import fullscreenVert from './shaders/fullscreen.vert?raw'

const CLARITY_WIDTH = 256
const CLARITY_HEIGHT = 160
export const CLARITY_DECAY_RATE = 0.15
const MAX_CLARITY_EMITTERS = 8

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

interface EmitterSummary {
  readonly pointerMode: number
  readonly pointerAlpha: number
  readonly toyCount: number
  readonly maxToyAlpha: number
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
    if (this.disposed || this.targets.isAllocated()) return
    this.targets.ensureSize(CLARITY_WIDTH, CLARITY_HEIGHT)
    this.settled = true
    this.maxEnergy = 0
  }

  step(dt: number, input: GardenFrameInput, mode: ClarityStepMode): boolean {
    if (this.disposed) return false
    this.ensureInitialized()
    const readTex = this.targets.read.texture
    if (!readTex) return false

    const safeDt = Math.min(0.04, Math.max(0.001, dt))
    const frameScale = Math.min(1.5, safeDt * 60)

    const pointerMoved = input.pointerSeq !== this.lastPointerSeq
    if (pointerMoved) this.lastPointerSeq = input.pointerSeq

    const emitters = this.collectEmitters(input, mode, frameScale, pointerMoved)
    const hasInput = emitters.pointerMode !== 0 || emitters.toyCount > 0
    if (this.settled && !hasInput) return false

    const { decay, minSub } = this.computeDecayStep(safeDt, mode)
    this.updateEnergyEstimate(emitters, decay, minSub)

    if (!hasInput && this.maxEnergy < CLARITY_EPSILON) {
      this.targets.clearAll()
      this.maxEnergy = 0
      this.settled = true
      this.rgba8Accum = 0
      return true
    }

    this.settled = false
    if (!hasInput && decay === 1 && minSub === 0) return false

    this.drawPass(readTex, input, emitters, decay, minSub)
    return true
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.targets.dispose()
    this.program.dispose()
  }

  private collectEmitters(
    input: GardenFrameInput,
    mode: ClarityStepMode,
    frameScale: number,
    pointerMoved: boolean,
  ): EmitterSummary {
    if (mode.docked || mode.reducedMotion) {
      return { pointerMode: 0, pointerAlpha: 0, toyCount: 0, maxToyAlpha: 0 }
    }

    let pointerMode = 0
    let pointerAlpha = 0
    if (input.pointerInside && pointerMoved) {
      pointerMode = 2
      pointerAlpha = 0.5
    } else if (input.pointerInside) {
      pointerMode = 1
      pointerAlpha = 0.13 * frameScale
    }

    let toyCount = 0
    let maxToyAlpha = 0
    for (const toy of input.toys) {
      if (toyCount >= MAX_CLARITY_EMITTERS) break
      const aura = toy.clarityAura
      if (!toy.dragging && !aura) continue

      const scale = toy.dragging ? 1.45 : (aura?.scale ?? 1)
      const baseAlpha = toy.dragging ? 0.78 : (aura?.idleAlpha ?? 0)
      const alpha = baseAlpha * frameScale
      if (alpha <= 0) continue

      const base = toyCount * 4
      this.toyRects[base] = toy.nx * CLARITY_WIDTH
      this.toyRects[base + 1] = (1 - toy.ny) * CLARITY_HEIGHT
      this.toyRects[base + 2] = Math.max(12, toy.rx * CLARITY_WIDTH * scale)
      this.toyRects[base + 3] = Math.max(12, toy.ry * CLARITY_HEIGHT * scale)
      this.toyAlphas[toyCount] = alpha
      if (alpha > maxToyAlpha) maxToyAlpha = alpha
      toyCount++
    }

    return { pointerMode, pointerAlpha, toyCount, maxToyAlpha }
  }

  private computeDecayStep(
    safeDt: number,
    mode: ClarityStepMode,
  ): { readonly decay: number; readonly minSub: number } {
    const decayRate = mode.reducedMotion
      ? CLARITY_REDUCED_DECAY_RATE
      : mode.docked
        ? CLARITY_DOCKED_DECAY_RATE
        : CLARITY_DECAY_RATE

    if (this.useR16F) {
      return { decay: computeClarityDecay(safeDt, decayRate), minSub: 0 }
    }

    this.rgba8Accum += safeDt
    if (this.rgba8Accum < RGBA8_FIXED_STEP) {
      return { decay: 1, minSub: 0 }
    }

    const steps = Math.min(6, Math.floor(this.rgba8Accum / RGBA8_FIXED_STEP))
    this.rgba8Accum -= steps * RGBA8_FIXED_STEP
    this.rgba8Ticks += steps

    const decay = computeClarityDecay(steps * RGBA8_FIXED_STEP, decayRate)
    const minSub =
      mode.docked || mode.reducedMotion
        ? (steps * 2) / 255
        : this.rgba8Ticks % 4 === 0
          ? 1 / 255
          : 0
    return { decay, minSub }
  }

  private updateEnergyEstimate(
    emitters: EmitterSummary,
    decay: number,
    minSub: number,
  ): void {
    this.maxEnergy = Math.max(0, this.maxEnergy * decay - minSub)
    if (emitters.pointerMode === 2) {
      this.maxEnergy = 1
    } else if (emitters.pointerMode === 1) {
      this.maxEnergy = Math.min(1, this.maxEnergy + emitters.pointerAlpha)
    }
    if (emitters.maxToyAlpha > 0) {
      this.maxEnergy = Math.min(1, this.maxEnergy + emitters.maxToyAlpha)
    }
  }

  private drawPass(
    readTex: WebGLTexture,
    input: GardenFrameInput,
    emitters: EmitterSummary,
    decay: number,
    minSub: number,
  ): void {
    const gl = this.gl
    const u = this.program.uniforms

    this.targets.write.bind()
    this.program.use()

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, readTex)

    gl.uniform2f(u.uSize, CLARITY_WIDTH, CLARITY_HEIGHT)
    gl.uniform1f(u.uDecay, decay)
    gl.uniform1f(u.uMinSub, minSub)
    gl.uniform1i(u.uPointerMode, emitters.pointerMode)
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
    gl.uniform1f(u.uPointerAlpha, emitters.pointerAlpha)
    gl.uniform1i(u.uToyCount, emitters.toyCount)
    if (emitters.toyCount > 0) {
      gl.uniform4fv(u.uToyRects, this.toyRects)
      gl.uniform1fv(u.uToyAlphas, this.toyAlphas)
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.targets.swap()
  }
}
