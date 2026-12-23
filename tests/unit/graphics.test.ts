import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GlassCopyAction,
  GlassNotifications,
  measureGlassHost,
  scheduleGlassMeasureAll,
} from '@/adapters/liquid-glass'
import { WaterPass, createFoliagePrng } from '@/graphics/pane'
import { createFoliage, growCanopy } from '@/graphics/pane/foliage'
import type { PaneFrameInput } from '@/engine/types'
import { ROOM_IDS } from '@/domain'
import { sculpt } from '@/graphics/creatures/models'
import { articulation, eyeOpening, type Pose } from '@/graphics/creatures/pose'
import { RenderTarget, createProgram } from '@/graphics/gl'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('3D canopy foliage', () => {
  it('generates exact bit-reproducible LCG sequences for far (78) and near (314) seeds', () => {
    const expectedLcg = (seed: number, count: number): number[] => {
      let state = seed >>> 0
      const out: number[] = []
      for (let i = 0; i < count; i++) {
        state = (Math.imul(1664525, state) + 0x3c6ef35f) >>> 0
        out.push(state / 4294967296)
      }
      return out
    }

    const farA = createFoliagePrng(78)
    const farB = createFoliagePrng(78)
    const near = createFoliagePrng(314)

    const farSeqA = Array.from({ length: 64 }, () => farA())
    const farSeqB = Array.from({ length: 64 }, () => farB())
    const nearSeq = Array.from({ length: 64 }, () => near())

    expect(farSeqA).toEqual(expectedLcg(78, 64))
    expect(farSeqA).toEqual(farSeqB)
    expect(nearSeq).toEqual(expectedLcg(314, 64))
    expect(farSeqA).not.toEqual(nearSeq)

    for (const v of [...farSeqA, ...nearSeq]) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('places repeatable overlapping sprays at distinct depths across the pane', () => {
    const canopy = growCanopy()
    expect(canopy).toEqual(growCanopy())
    expect(canopy.length % 8).toBe(0)
    const roots = new Set<string>()
    const depths = []
    for (let i = 0; i < canopy.length; i += 8) {
      const [x, y, depth, length] = canopy.subarray(i, i + 4)
      expect(length).toBeGreaterThan(0)
      expect(depth).toBeGreaterThan(0)
      expect(depth).toBeLessThan(1)
      depths.push(depth)
      roots.add([x, y].join(','))
    }
    expect(roots.size).toBeLessThan(depths.length)
    expect(Math.min(...depths)).toBeLessThan(0.05)
    expect(Math.max(...depths)).toBeGreaterThan(0.75)
    expect(canopy.every(Number.isFinite)).toBe(true)
  })

  it('cleans up the leaf mesh and linked program if a buffer allocation fails', () => {
    const vao = {}
    const buffer = {}
    const gl = {
      createShader: () => ({}),
      shaderSource: vi.fn(),
      compileShader: vi.fn(),
      getShaderParameter: () => true,
      deleteShader: vi.fn(),
      createProgram: () => ({}),
      attachShader: vi.fn(),
      linkProgram: vi.fn(),
      getProgramParameter: () => true,
      getUniformLocation: () => null,
      createVertexArray: () => vao,
      createBuffer: vi.fn().mockReturnValueOnce(buffer).mockReturnValueOnce(null),
      deleteBuffer: vi.fn(),
      deleteVertexArray: vi.fn(),
      deleteProgram: vi.fn(),
    } as unknown as WebGL2RenderingContext
    expect(() => createFoliage(gl)).toThrow('Cannot allocate foliage mesh')
    expect(gl.deleteBuffer).toHaveBeenCalledWith(buffer)
    expect(gl.deleteVertexArray).toHaveBeenCalledWith(vao)
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1)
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

describe('Sculpted glass creatures', () => {
  it.each(ROOM_IDS)('keeps the sleeping pose for %s until it wakes', (id) => {
    expect(eyeOpening(id, true, false)).toBe(0)
    expect(eyeOpening(id, true, true)).toBe(1)
    expect(eyeOpening(id, false, true)).toBe(1)
    expect(eyeOpening(id, false, false)).toBe(id === 'stack' ? 0 : 1)
  })

  it.each(ROOM_IDS)('builds a complete indexed mesh with moving joints for %s', (id) => {
    const mesh = sculpt(id)
    expect(mesh.vertices.every(Number.isFinite)).toBe(true)
    expect(mesh.vertices.length % 13).toBe(0)
    expect(mesh.indices.every(i => i >= 0 && i < mesh.vertices.length / 13)).toBe(true)
    expect(mesh.parts.length).toBeGreaterThan(1)
    expect(mesh.parts.reduce((count, part) => count + part.count, 0)).toBe(mesh.indices.length)
    const base: Pose = {id, time:0, night:false, active:0, look:0, roll:0, pitch:0, swing:0}
    const pose = (active: number) => mesh.parts.map(({joint}) => articulation(joint, {...base, active}))
    expect(pose(1)).not.toEqual(pose(0))
  })
})

describe('Lazy notifications and WebGL2 core safety', () => {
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

  it('allocates RGBA8 and depth RenderTargets lazily on first ensureSize and disposes cleanly', () => {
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
      FRAMEBUFFER: 0x8d40,
      COLOR_ATTACHMENT0: 0x8ce0,
      DEPTH_ATTACHMENT: 0x8d00,
      RENDERBUFFER: 0x8d41,
      DEPTH_COMPONENT24: 0x81a6,
      FRAMEBUFFER_COMPLETE: 0x8cd5,
      COLOR_BUFFER_BIT: 0x4000,
      createRenderbuffer: vi.fn(() => ({})),
      bindRenderbuffer: vi.fn(),
      renderbufferStorage: vi.fn(),
      framebufferRenderbuffer: vi.fn(),
      deleteRenderbuffer: vi.fn(),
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

    const colorRt = new RenderTarget(gl)
    const depthRt = new RenderTarget(gl, { depth: true })

    // Lazy: zero GPU allocations in constructors
    expect(createTexture).not.toHaveBeenCalled()
    expect(createFramebuffer).not.toHaveBeenCalled()
    expect(gl.createRenderbuffer).not.toHaveBeenCalled()
    expect(colorRt.isAllocated()).toBe(false)
    expect(depthRt.isAllocated()).toBe(false)

    // Allocate on first real size
    expect(colorRt.ensureSize(256, 160)).toBe(true)
    expect(colorRt.ensureSize(256, 160)).toBe(false)
    expect(depthRt.ensureSize(320, 200)).toBe(true)
    expect(depthRt.ensureSize(320, 200)).toBe(false)

    expect(createTexture).toHaveBeenCalledTimes(2)
    expect(createFramebuffer).toHaveBeenCalledTimes(2)
    expect(gl.createRenderbuffer).toHaveBeenCalledTimes(1)
    expect(gl.texImage2D).toHaveBeenCalledWith(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      256,
      160,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    )

    // Resize reuses existing handles and reallocates depth storage
    expect(depthRt.ensureSize(640, 360)).toBe(true)
    expect(gl.renderbufferStorage).toHaveBeenCalledTimes(2)
    expect(gl.framebufferRenderbuffer).toHaveBeenCalledTimes(1)

    colorRt.dispose()
    depthRt.dispose()
    expect(gl.deleteRenderbuffer).toHaveBeenCalledTimes(1)
    expect(deleteTexture).toHaveBeenCalledTimes(2)
    expect(deleteFramebuffer).toHaveBeenCalledTimes(2)
    expect(colorRt.isAllocated()).toBe(false)
    expect(depthRt.isAllocated()).toBe(false)
  })

  it('renders the rain without any extra cursor passes or textures', () => {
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
      uniform4f: vi.fn(),
      enable: vi.fn(),
      disable: vi.fn(),
      blendEquation: vi.fn(),
      drawArraysInstanced: vi.fn(),
      drawArrays,
    } as unknown as WebGL2RenderingContext

    const pass = new WaterPass(gl)
    pass.resize(1200, 650)
    const input: PaneFrameInput = {
      basinWidth: 1228,
      basinHeight: 678,
      toys: [],
    }

    for (let i = 0; i < 4; i++) {
      pass.step(1 / 60, input, true)
    }
    expect(drawArrays).not.toHaveBeenCalled()
    expect(gl.createTexture).not.toHaveBeenCalled()
    expect(pass.renderRain(1200, 650)).toBeTruthy()
    expect(drawArrays).toHaveBeenCalledTimes(1)
    expect(gl.createTexture).toHaveBeenCalledTimes(1)
    pass.step(1 / 60, input, false)
    pass.renderRain(1200, 650)
    expect(drawArrays).toHaveBeenCalledTimes(1)
    pass.dispose()
  })
})
