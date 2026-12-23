import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GLASS_OPTICS_PRESETS,
  GlassCopyAction,
  GlassNotifications,
  measureGlassHost,
  scheduleGlassMeasureAll,
} from '@/adapters/liquid-glass'
import {
  CLARITY_DECAY_RATE,
  ClarityPass,
  FAR_FOLIAGE_SEED,
  FOLIAGE_HEIGHT,
  FOLIAGE_WIDTH,
  NEAR_FOLIAGE_SEED,
  acquireFoliageAtlas,
  computeClarityDecay,
  createFoliagePrng,
  resetFoliageAtlasCache,
  shrinkTemporaryCanvas,
} from '@/graphics/garden'
import type { GardenFrameInput } from '@/engine/types'
import { PingPongTarget, RenderTarget, createProgram } from '@/graphics/gl'

afterEach(() => {
  cleanup()
  resetFoliageAtlasCache()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('computeClarityDecay frame-rate independence', () => {
  it('produces identical 1-second decay at 60Hz, 120Hz, and 144Hz', () => {
    const simulateSecond = (hz: number) => {
      const step = computeClarityDecay(1 / hz)
      let clarity = 1
      for (let i = 0; i < hz; i++) {
        clarity *= step
      }
      return clarity
    }

    const expected = Math.exp(-CLARITY_DECAY_RATE)
    const at60 = simulateSecond(60)
    const at120 = simulateSecond(120)
    const at144 = simulateSecond(144)

    expect(at60).toBeCloseTo(expected, 10)
    expect(at120).toBeCloseTo(expected, 10)
    expect(at144).toBeCloseTo(expected, 10)
    expect(Math.abs(at60 - at120)).toBeLessThan(1e-12)
    expect(Math.abs(at120 - at144)).toBeLessThan(1e-12)
  })

  it('produces identical multi-second decay with variable dt steps and guards invalid dt', () => {
    expect(computeClarityDecay(0)).toBe(1)
    expect(computeClarityDecay(-0.016)).toBe(1)
    expect(computeClarityDecay(Number.NaN)).toBe(1)
    expect(computeClarityDecay(0.016, 0)).toBe(1)

    // Sum of irregular frame times totalling 6.0 seconds matches Math.exp(-0.15 * 6)
    const dts = [1 / 60, 1 / 120, 1 / 144, 0.025, 0.008]
    let total = 0
    let clarity = 1
    let idx = 0
    while (total < 6) {
      const remaining = 6 - total
      const dt = Math.min(remaining, dts[idx % dts.length])
      clarity *= computeClarityDecay(dt)
      total += dt
      idx++
    }
    expect(clarity).toBeCloseTo(Math.exp(-CLARITY_DECAY_RATE * 6), 10)
  })
})

describe('foliageAtlas deterministic PRNG & ref-counted caching', () => {
  it('generates exact bit-reproducible LCG sequences for far (78) and near (314) seeds', () => {
    expect(FAR_FOLIAGE_SEED).toBe(78)
    expect(NEAR_FOLIAGE_SEED).toBe(314)
    expect(FOLIAGE_WIDTH).toBe(1600)
    expect(FOLIAGE_HEIGHT).toBe(1400)

    const referenceLcg = (seed: number, count: number): number[] => {
      let state = seed >>> 0
      const out: number[] = []
      for (let i = 0; i < count; i++) {
        state = (Math.imul(1664525, state) + 0x3c6ef35f) >>> 0
        out.push(state / 4294967296)
      }
      return out
    }

    const farA = createFoliagePrng(FAR_FOLIAGE_SEED)
    const farB = createFoliagePrng(FAR_FOLIAGE_SEED)
    const near = createFoliagePrng(NEAR_FOLIAGE_SEED)

    const farSeqA = Array.from({ length: 64 }, () => farA())
    const farSeqB = Array.from({ length: 64 }, () => farB())
    const nearSeq = Array.from({ length: 64 }, () => near())

    expect(farSeqA).toEqual(referenceLcg(78, 64))
    expect(farSeqA).toEqual(farSeqB)
    expect(nearSeq).toEqual(referenceLcg(314, 64))
    expect(farSeqA).not.toEqual(nearSeq)

    for (const v of [...farSeqA, ...nearSeq]) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('deduplicates StrictMode double-mount bakes and shrinks temporary fallback canvases on release', async () => {
    vi.useFakeTimers()

    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      rotate: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      ellipse: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    } as unknown as CanvasRenderingContext2D

    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(mockCtx)

    // Simulate React StrictMode mount 1 -> unmount 1 -> mount 2
    const lease1 = acquireFoliageAtlas()
    lease1.release()
    const lease2 = acquireFoliageAtlas()

    // Both leases share the exact same bake promise (only baked once: 2 layers total)
    expect(lease2.promise).toBe(lease1.promise)

    const atlas = await lease2.promise
    expect(getContextSpy).toHaveBeenCalledTimes(2)
    expect(atlas.preFlipped).toBe(true)
    expect(atlas.far).toBeInstanceOf(HTMLCanvasElement)
    expect(atlas.near).toBeInstanceOf(HTMLCanvasElement)

    const farCanvas = atlas.far as HTMLCanvasElement
    const nearCanvas = atlas.near as HTMLCanvasElement
    expect(farCanvas.width).toBe(1600)
    expect(farCanvas.height).toBe(1400)

    lease2.release()
    await vi.advanceTimersByTimeAsync(2000)

    expect(farCanvas.width).toBe(0)
    expect(farCanvas.height).toBe(0)
    expect(nearCanvas.width).toBe(0)
    expect(nearCanvas.height).toBe(0)
  })

  it('shrinkTemporaryCanvas zeroes canvas backing dimensions', () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1400
    shrinkTemporaryCanvas(canvas)
    expect(canvas.width).toBe(0)
    expect(canvas.height).toBe(0)
  })
})

describe('measureBridge double-rAF coalescing', () => {
  let rafQueue: Map<number, FrameRequestCallback>
  let nextRafId: number

  beforeEach(() => {
    rafQueue = new Map()
    nextRafId = 1
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })
  })

  const flushRafFrame = () => {
    const entries = Array.from(rafQueue.entries())
    rafQueue.clear()
    for (const [, cb] of entries) {
      cb(performance.now())
    }
  }

  it('coalesces overlapping scheduleGlassMeasureAll calls into one double-rAF dispatch', () => {
    const container = document.createElement('div')
    const hostA = document.createElement('div')
    hostA.setAttribute('data-glass-host', '')
    const hostB = document.createElement('div')
    hostB.setAttribute('data-glass-host', '')
    container.append(hostA, hostB)
    document.body.appendChild(container)

    let countA = 0
    let countB = 0
    hostA.addEventListener('glass-measure', () => countA++)
    hostB.addEventListener('glass-measure', () => countB++)

    scheduleGlassMeasureAll(container)
    scheduleGlassMeasureAll(container)
    scheduleGlassMeasureAll(container)

    // Coalesced into a single queued rAF for frame 1
    expect(rafQueue.size).toBe(1)

    // Frame 1 only queues frame 2 (does not dispatch yet)
    flushRafFrame()
    expect(countA).toBe(0)
    expect(countB).toBe(0)
    expect(rafQueue.size).toBe(1)

    // Frame 2 dispatches once per host
    flushRafFrame()
    expect(countA).toBe(1)
    expect(countB).toBe(1)
    expect(rafQueue.size).toBe(0)

    // Subsequent call after completion starts a fresh cycle cleanly
    scheduleGlassMeasureAll(container)
    flushRafFrame()
    flushRafFrame()
    expect(countA).toBe(2)
    expect(countB).toBe(2)

    container.remove()
  })

  it('cancels pending double-rAF cleanly when all callers cancel before frame 2', () => {
    const container = document.createElement('div')
    const host = document.createElement('div')
    host.setAttribute('data-glass-host', '')
    container.append(host)

    let fired = 0
    host.addEventListener('glass-measure', () => fired++)

    const cancel1 = scheduleGlassMeasureAll(container)
    const cancel2 = scheduleGlassMeasureAll(container)

    cancel1()
    // Second waiter still active
    expect(rafQueue.size).toBe(1)

    flushRafFrame()
    expect(rafQueue.size).toBe(1)

    cancel2()
    expect(rafQueue.size).toBe(0)

    flushRafFrame()
    expect(fired).toBe(0)
  })

  it('dispatches glass-measure directly via measureGlassHost', () => {
    const host = document.createElement('button')
    let fired = 0
    host.addEventListener('glass-measure', () => fired++)

    measureGlassHost(null)
    measureGlassHost(undefined)
    measureGlassHost(host)
    expect(fired).toBe(1)
  })
})

describe('GlassCopyAction state machine', () => {
  it('transitions idle -> pending -> success -> idle after resetAfter', async () => {
    vi.useFakeTimers()

    let resolveCopy!: () => void
    const onCopy = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveCopy = resolve
        }),
    )

    render(
      createElement(GlassCopyAction, {
        idleLabel: 'Copy',
        pendingLabel: 'Copying',
        successLabel: 'Copied',
        errorLabel: 'Failed',
        onCopy,
        resetAfter: 2200,
      }),
    )

    const button = screen.getByRole('button', { name: 'Copy' })
    expect(button.getAttribute('data-state')).toBe('idle')
    expect(button.getAttribute('aria-busy')).toBe('false')

    // Click -> pending
    fireEvent.click(button)
    expect(onCopy).toHaveBeenCalledTimes(1)
    expect(button.getAttribute('data-state')).toBe('pending')
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('Copying')

    // Duplicate click while pending is ignored
    fireEvent.click(button)
    expect(onCopy).toHaveBeenCalledTimes(1)

    // Resolve -> success
    await act(async () => {
      resolveCopy()
      await Promise.resolve()
    })
    expect(button.getAttribute('data-state')).toBe('success')
    expect(button.getAttribute('aria-busy')).toBe('false')
    expect(screen.getByRole('status').textContent).toBe('Copied')

    // Before resetAfter -> still success
    act(() => {
      vi.advanceTimersByTime(2199)
    })
    expect(button.getAttribute('data-state')).toBe('success')

    // At resetAfter -> resets to idle
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(button.getAttribute('data-state')).toBe('idle')
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('transitions idle -> pending -> error -> retry / auto-reset on failure', async () => {
    vi.useFakeTimers()

    let rejectCopy!: (err: Error) => void
    const onCopy = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectCopy = reject
        }),
    )
    const onCopyError = vi.fn()

    render(
      createElement(GlassCopyAction, {
        idleLabel: 'Copy',
        pendingLabel: 'Copying',
        successLabel: 'Copied',
        errorLabel: 'Copy failed',
        onCopy,
        onCopyError,
        resetAfter: 2200,
      }),
    )

    const button = screen.getByRole('button', { name: 'Copy' })
    fireEvent.click(button)
    expect(button.getAttribute('data-state')).toBe('pending')

    const failure = new Error('Clipboard denied')
    await act(async () => {
      rejectCopy(failure)
      await Promise.resolve()
    })

    expect(button.getAttribute('data-state')).toBe('error')
    expect(onCopyError).toHaveBeenCalledWith(failure)
    expect(screen.getByRole('status').textContent).toBe('Copy failed')
    expect(button.getAttribute('aria-disabled')).toBeNull()

    // Auto-resets back to idle after resetAfter
    act(() => {
      vi.advanceTimersByTime(2200)
    })
    expect(button.getAttribute('data-state')).toBe('idle')
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('catches synchronous throws from onCopy and allows immediate retry from error state', async () => {
    vi.useFakeTimers()

    let attempt = 0
    const onCopy = vi.fn(() => {
      attempt++
      if (attempt === 1) {
        throw new Error('Sync failure')
      }
      return Promise.resolve()
    })
    const onCopyError = vi.fn()

    render(
      createElement(GlassCopyAction, {
        idleLabel: 'Copy',
        pendingLabel: 'Copying',
        successLabel: 'Copied',
        errorLabel: 'Retry copy',
        onCopy,
        onCopyError,
        resetAfter: 2200,
      }),
    )

    const button = screen.getByRole('button', { name: 'Copy' })

    // First click throws synchronously -> enters error state
    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })
    expect(button.getAttribute('data-state')).toBe('error')
    expect(onCopyError).toHaveBeenCalledTimes(1)

    // Clicking immediately while in error state retries cleanly -> success
    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })
    expect(onCopy).toHaveBeenCalledTimes(2)
    expect(button.getAttribute('data-state')).toBe('success')
  })
})

describe('Liquid Glass presets, lazy notifications, and WebGL2 core safety', () => {
  it('preserves all 4 exact GlassOptics presets verbatim', () => {
    expect(GLASS_OPTICS_PRESETS.loupe).toMatchObject({
      bendMode: 'bezel',
      bendDepth: 0.62,
      refraction: 2.55,
      dispersion: 0.68,
      zoom: 1.32,
      rimShine: 0.96,
      saturation: 1.28,
      light: 0.94,
    })
    expect(GLASS_OPTICS_PRESETS.dome).toMatchObject({
      bendDepth: 0.52,
      refraction: 2.05,
      dispersion: 0.5,
      zoom: 1.1,
    })
    expect(GLASS_OPTICS_PRESETS.paperweight).toMatchObject({
      bendDepth: 0.46,
      refraction: 2.18,
      dispersion: 0.56,
      zoom: 1.12,
    })
    expect(GLASS_OPTICS_PRESETS.block).toMatchObject({
      bendDepth: 0.36,
      refraction: 1.98,
      dispersion: 0.48,
      zoom: 1.09,
    })
  })

  it('keeps GlassNotifications unmounted until first notification call', () => {
    const { container } = render(createElement(GlassNotifications))
    expect(container.innerHTML).toBe('')
  })

  it('cleans up vertex shader automatically when fragment shader compilation fails', () => {
    const vs = { id: 'vs' } as unknown as WebGLShader
    const fs = { id: 'fs' } as unknown as WebGLShader
    const deleteShader = vi.fn()
    const gl = {
      VERTEX_SHADER: 0x8b31,
      FRAGMENT_SHADER: 0x8b30,
      COMPILE_STATUS: 0x8b81,
      createShader: vi.fn((type: number) => (type === 0x8b31 ? vs : fs)),
      shaderSource: vi.fn(),
      compileShader: vi.fn(),
      getShaderParameter: vi.fn((shader: WebGLShader) => shader === vs),
      getShaderInfoLog: vi.fn(() => 'syntax error'),
      deleteShader,
    } as unknown as WebGL2RenderingContext

    expect(() => createProgram(gl, 'vs', 'bad fs', [])).toThrow(/Shader compile error/)
    expect(deleteShader).toHaveBeenCalledWith(fs)
    expect(deleteShader).toHaveBeenCalledWith(vs)
  })

  it('allocates RenderTarget and PingPongTarget lazily on first ensureSize and disposes cleanly', () => {
    const createTexture = vi.fn(() => ({}) as WebGLTexture)
    const createFramebuffer = vi.fn(() => ({}) as WebGLFramebuffer)
    const deleteTexture = vi.fn()
    const deleteFramebuffer = vi.fn()

    const gl = {
      TEXTURE_2D: 0x0de1,
      TEXTURE_MIN_FILTER: 0x2801,
      TEXTURE_MAG_FILTER: 0x2800,
      TEXTURE_WRAP_S: 0x2802,
      TEXTURE_WRAP_T: 0x2803,
      LINEAR: 0x2601,
      NEAREST: 0x2600,
      CLAMP_TO_EDGE: 0x812f,
      RGBA8: 0x8058,
      RGBA: 0x1908,
      UNSIGNED_BYTE: 0x1401,
      R16F: 0x822d,
      RED: 0x1903,
      HALF_FLOAT: 0x140b,
      FRAMEBUFFER: 0x8d40,
      COLOR_ATTACHMENT0: 0x8ce0,
      FRAMEBUFFER_COMPLETE: 0x8cd5,
      COLOR_BUFFER_BIT: 0x4000,
      createTexture,
      createFramebuffer,
      deleteTexture,
      deleteFramebuffer,
      bindTexture: vi.fn(),
      texParameteri: vi.fn(),
      texImage2D: vi.fn(),
      bindFramebuffer: vi.fn(),
      framebufferTexture2D: vi.fn(),
      checkFramebufferStatus: vi.fn(() => 0x8cd5),
      viewport: vi.fn(),
      clearColor: vi.fn(),
      clear: vi.fn(),
    } as unknown as WebGL2RenderingContext

    const rt = new RenderTarget(gl, { format: 'rgba8' })
    const pp = new PingPongTarget(gl, { format: 'r16f' })

    // Lazy: zero GPU allocations in constructors
    expect(createTexture).not.toHaveBeenCalled()
    expect(createFramebuffer).not.toHaveBeenCalled()
    expect(rt.isAllocated()).toBe(false)
    expect(pp.isAllocated()).toBe(false)

    // Allocate on first real size
    expect(rt.ensureSize(320, 200)).toBe(true)
    expect(rt.ensureSize(320, 200)).toBe(false)
    expect(pp.ensureSize(256, 160)).toBe(true)

    expect(createTexture).toHaveBeenCalledTimes(3)
    expect(createFramebuffer).toHaveBeenCalledTimes(3)

    const initialRead = pp.read
    pp.swap()
    expect(pp.read).not.toBe(initialRead)

    rt.dispose()
    pp.dispose()
    expect(deleteTexture).toHaveBeenCalledTimes(3)
    expect(deleteFramebuffer).toHaveBeenCalledTimes(3)
    expect(rt.isAllocated()).toBe(false)
    expect(pp.isAllocated()).toBe(false)
  })

  it('tracks declarative clarityAura (any index), never mutates input, and settles to sleep when docked', () => {
    const uniform1i = vi.fn()
    const drawArrays = vi.fn()
    const gl = {
      VERTEX_SHADER: 0x8b31,
      FRAGMENT_SHADER: 0x8b30,
      COMPILE_STATUS: 0x8b81,
      LINK_STATUS: 0x8b82,
      TEXTURE0: 0x84c0,
      TEXTURE_2D: 0x0de1,
      TEXTURE_MIN_FILTER: 0x2801,
      TEXTURE_MAG_FILTER: 0x2800,
      TEXTURE_WRAP_S: 0x2802,
      TEXTURE_WRAP_T: 0x2803,
      LINEAR: 0x2601,
      CLAMP_TO_EDGE: 0x812f,
      R16F: 0x822d,
      RED: 0x1903,
      HALF_FLOAT: 0x140b,
      RGBA8: 0x8058,
      RGBA: 0x1908,
      UNSIGNED_BYTE: 0x1401,
      FRAMEBUFFER: 0x8d40,
      COLOR_ATTACHMENT0: 0x8ce0,
      FRAMEBUFFER_COMPLETE: 0x8cd5,
      COLOR_BUFFER_BIT: 0x4000,
      TRIANGLES: 0x0004,
      createShader: vi.fn(() => ({}) as WebGLShader),
      shaderSource: vi.fn(),
      compileShader: vi.fn(),
      getShaderParameter: vi.fn(() => true),
      getShaderInfoLog: vi.fn(() => ''),
      deleteShader: vi.fn(),
      createProgram: vi.fn(() => ({}) as WebGLProgram),
      attachShader: vi.fn(),
      linkProgram: vi.fn(),
      getProgramParameter: vi.fn(() => true),
      getProgramInfoLog: vi.fn(() => ''),
      deleteProgram: vi.fn(),
      getUniformLocation: vi.fn((_p: WebGLProgram, name: string) => ({ name }) as unknown as WebGLUniformLocation),
      useProgram: vi.fn(),
      createTexture: vi.fn(() => ({}) as WebGLTexture),
      createFramebuffer: vi.fn(() => ({}) as WebGLFramebuffer),
      deleteTexture: vi.fn(),
      deleteFramebuffer: vi.fn(),
      activeTexture: vi.fn(),
      bindTexture: vi.fn(),
      texParameteri: vi.fn(),
      texImage2D: vi.fn(),
      bindFramebuffer: vi.fn(),
      framebufferTexture2D: vi.fn(),
      checkFramebufferStatus: vi.fn(() => 0x8cd5),
      viewport: vi.fn(),
      clearColor: vi.fn(),
      clear: vi.fn(),
      uniform1i,
      uniform1f: vi.fn(),
      uniform2f: vi.fn(),
      uniform4fv: vi.fn(),
      uniform1fv: vi.fn(),
      drawArrays,
    } as unknown as WebGL2RenderingContext

    const pass = new ClarityPass(gl, true)
    expect(pass.isUsingFloatFormat()).toBe(true)
    expect(pass.isSettled()).toBe(true)

    // Place declarative clarityAura at index 0 (NOT index 2) to prove zero hardcoded i === 2
    const input: GardenFrameInput = {
      pointerNx: 0.5,
      pointerNy: 0.5,
      prevPointerNx: 0.4,
      prevPointerNy: 0.5,
      pointerInside: true,
      pointerSeq: 1,
      toys: [
        {
          id: 'ai-rag',
          nx: 0.3,
          ny: 0.4,
          rx: 0.08,
          ry: 0.1,
          dragging: false,
          clarityAura: { idleAlpha: 0.26, scale: 0.92 },
        },
      ],
    }

    const changed = pass.step(1 / 60, input, { docked: false, reducedMotion: false })
    expect(changed).toBe(true)
    expect(pass.isSettled()).toBe(false)
    expect(input.pointerSeq).toBe(1) // Consumer never mutates producer state
    expect(drawArrays).toHaveBeenCalledTimes(1)
    expect(uniform1i).toHaveBeenCalledWith(expect.objectContaining({ name: 'uToyCount' }), 1)

    // Docked: clarity decays cleanly until settled and then skips GPU draw calls
    for (let i = 0; i < 120; i++) {
      pass.step(1 / 60, input, { docked: true, reducedMotion: false })
    }
    expect(pass.isSettled()).toBe(true)

    const drawsAtSettle = drawArrays.mock.calls.length
    const idleStep = pass.step(1 / 60, input, { docked: true, reducedMotion: false })
    expect(idleStep).toBe(false)
    expect(drawArrays.mock.calls.length).toBe(drawsAtSettle)

    pass.dispose()
  })
})
