import { act, cleanup, render } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FrameScheduler } from '@/engine/frameScheduler'
import type { FrameContext, PaneFrameInput } from '@/engine'
import { PaneRenderer } from '@/graphics/pane'
import { GlassPane } from '@/adapters/GlassPane'
import { paintBasinHeadlineCanvas } from '@/graphics/pane/basinTextTexture'
import {
  GPUAllocationError,
  RenderTarget,
  createProgram,
  createWebGL2Context,
} from '@/graphics/gl'

interface FakeGLControls {
  lost: boolean
  failRenderbuffer: boolean
  failShaderCompile: boolean
  failFramebufferAtCall: number | null
  throwOnCreateVao: Error | null
  throwOnUniform2f: Error | null
  throwOnTexImage2D: Error | null
}

interface FakeGLHarness {
  readonly gl: WebGL2RenderingContext
  readonly controls: FakeGLControls
  readonly live: {
    readonly shaders: Set<object>
    readonly programs: Set<object>
    readonly textures: Set<object>
    readonly framebuffers: Set<object>
    readonly renderbuffers: Set<object>
    readonly vaos: Set<object>
    readonly buffers: Set<object>
  }
  readonly deletedCounts: {
    shaders: number
    programs: number
    textures: number
    framebuffers: number
    renderbuffers: number
    vaos: number
    buffers: number
  }
  readonly doubleDeletes: string[]
  readonly uniform1fCalls: Array<{ readonly name: string; readonly value: number }>
  readonly drawCalls: () => number
  readonly resetDrawCalls: () => void
  readonly totalLiveHandles: () => number
  readonly resetHandleTracking: () => void
}

function createFakeGL(initial: Partial<FakeGLControls> = {}): FakeGLHarness {
  const controls: FakeGLControls = {
    lost: false,
    failRenderbuffer: false,
    failShaderCompile: false,
    failFramebufferAtCall: null,
    throwOnCreateVao: null,
    throwOnUniform2f: null,
    throwOnTexImage2D: null,
    ...initial,
  }

  let nextId = 1
  let fboCheckCount = 0
  let drawCount = 0

  const live = {
    shaders: new Set<object>(),
    programs: new Set<object>(),
    textures: new Set<object>(),
    framebuffers: new Set<object>(),
    renderbuffers: new Set<object>(),
    vaos: new Set<object>(),
    buffers: new Set<object>(),
  }

  const deletedCounts = {
    shaders: 0,
    programs: 0,
    textures: 0,
    framebuffers: 0,
    renderbuffers: 0,
    vaos: 0,
    buffers: 0,
  }

  const doubleDeletes: string[] = []
  const uniform1fCalls: Array<{ readonly name: string; readonly value: number }> = []

  const trackDelete = (
    kind: keyof typeof live,
    handle: object | null | undefined,
  ) => {
    if (!handle) return
    if (!live[kind].delete(handle)) {
      doubleDeletes.push(`${kind}:${JSON.stringify(handle)}`)
      return
    }
    deletedCounts[kind]++
  }

  const gl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    TEXTURE0: 0x84c0,
    TEXTURE1: 0x84c1,
    TEXTURE2: 0x84c2,
    TEXTURE3: 0x84c3,
    TEXTURE4: 0x84c4,
    TEXTURE5: 0x84c5,
    TEXTURE6: 0x84c6,
    TEXTURE7: 0x84c7,
    TEXTURE_2D: 0x0de1,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    UNPACK_FLIP_Y_WEBGL: 0x9240,
    LINEAR: 0x2601,
    NEAREST: 0x2600,
    CLAMP_TO_EDGE: 0x812f,
    RGBA8: 0x8058,
    RGBA: 0x1908,
    UNSIGNED_BYTE: 0x1401,
    UNSIGNED_SHORT: 0x1403,
    FLOAT: 0x1406,
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    STATIC_DRAW: 0x88e4,
    FRAMEBUFFER: 0x8d40,
    COLOR_ATTACHMENT0: 0x8ce0,
    DEPTH_ATTACHMENT: 0x8d00,
    RENDERBUFFER: 0x8d41,
    DEPTH_COMPONENT24: 0x81a6,
    FRAMEBUFFER_COMPLETE: 0x8cd5,
    FRAMEBUFFER_INCOMPLETE_ATTACHMENT: 0x8cd6,
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    DEPTH_TEST: 0x0b71,
    BLEND: 0x0be2,
    MAX: 0x8008,
    FUNC_ADD: 0x8006,
    TRIANGLES: 0x0004,
    TRIANGLE_STRIP: 0x0005,

    isContextLost: vi.fn(() => controls.lost),
    getExtension: vi.fn(() => null),

    createShader: vi.fn(() => {
      if (controls.lost) return null
      const obj = { id: `shader-${nextId++}` }
      live.shaders.add(obj)
      return obj as unknown as WebGLShader
    }),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => !controls.failShaderCompile),
    getShaderInfoLog: vi.fn(() =>
      controls.failShaderCompile ? 'simulated compile failure' : '',
    ),
    deleteShader: vi.fn((shader: WebGLShader | null) =>
      trackDelete('shaders', shader as unknown as object | null),
    ),

    createProgram: vi.fn(() => {
      if (controls.lost) return null
      const obj = { id: `program-${nextId++}` }
      live.programs.add(obj)
      return obj as unknown as WebGLProgram
    }),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => ''),
    deleteProgram: vi.fn((prog: WebGLProgram | null) =>
      trackDelete('programs', prog as unknown as object | null),
    ),
    getUniformLocation: vi.fn(
      (_program: WebGLProgram, name: string) =>
        ({ name }) as unknown as WebGLUniformLocation,
    ),
    useProgram: vi.fn(),

    createVertexArray: vi.fn(() => {
      if (controls.throwOnCreateVao) throw controls.throwOnCreateVao
      if (controls.lost) return null
      const obj = { id: `vao-${nextId++}` }
      live.vaos.add(obj)
      return obj as unknown as WebGLVertexArrayObject
    }),
    bindVertexArray: vi.fn(),
    deleteVertexArray: vi.fn((vao: WebGLVertexArrayObject | null) =>
      trackDelete('vaos', vao as unknown as object | null),
    ),

    createBuffer: vi.fn(() => {
      if (controls.lost) return null
      const obj = { id: `buf-${nextId++}` }
      live.buffers.add(obj)
      return obj as unknown as WebGLBuffer
    }),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    deleteBuffer: vi.fn((buf: WebGLBuffer | null) =>
      trackDelete('buffers', buf as unknown as object | null),
    ),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    vertexAttribDivisor: vi.fn(),

    createTexture: vi.fn(() => {
      if (controls.lost) return null
      const obj = { id: `tex-${nextId++}` }
      live.textures.add(obj)
      return obj as unknown as WebGLTexture
    }),
    activeTexture: vi.fn(),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    pixelStorei: vi.fn(),
    texImage2D: vi.fn(() => {
      if (controls.throwOnTexImage2D) throw controls.throwOnTexImage2D
    }),
    deleteTexture: vi.fn((tex: WebGLTexture | null) =>
      trackDelete('textures', tex as unknown as object | null),
    ),

    createFramebuffer: vi.fn(() => {
      if (controls.lost) return null
      const obj = { id: `fbo-${nextId++}` }
      live.framebuffers.add(obj)
      return obj as unknown as WebGLFramebuffer
    }),
    bindFramebuffer: vi.fn(),
    framebufferTexture2D: vi.fn(),
    framebufferRenderbuffer: vi.fn(),
    checkFramebufferStatus: vi.fn(() => {
      fboCheckCount++
      if (
        controls.failFramebufferAtCall !== null &&
        fboCheckCount === controls.failFramebufferAtCall
      ) {
        return 0x8cd6
      }
      return 0x8cd5
    }),
    deleteFramebuffer: vi.fn((fbo: WebGLFramebuffer | null) =>
      trackDelete('framebuffers', fbo as unknown as object | null),
    ),

    createRenderbuffer: vi.fn(() => {
      if (controls.lost || controls.failRenderbuffer) return null
      const obj = { id: `rbo-${nextId++}` }
      live.renderbuffers.add(obj)
      return obj as unknown as WebGLRenderbuffer
    }),
    bindRenderbuffer: vi.fn(),
    renderbufferStorage: vi.fn(),
    deleteRenderbuffer: vi.fn((rbo: WebGLRenderbuffer | null) =>
      trackDelete('renderbuffers', rbo as unknown as object | null),
    ),

    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    enable: vi.fn(),
    disable: vi.fn(),
    blendEquation: vi.fn(),
    uniform1i: vi.fn(),
    uniform1f: vi.fn((loc: WebGLUniformLocation | null, value: number) => {
      const name = (loc as unknown as { name?: string } | null)?.name ?? ''
      uniform1fCalls.push({ name, value })
    }),
    uniform2f: vi.fn(() => {
      if (controls.throwOnUniform2f) throw controls.throwOnUniform2f
    }),
    uniform4f: vi.fn(),
    uniform4fv: vi.fn(),
    drawArrays: vi.fn(() => {
      drawCount++
    }),
    drawArraysInstanced: vi.fn(() => {
      drawCount++
    }),
    drawElementsInstanced: vi.fn(() => {
      drawCount++
    }),
  } as unknown as WebGL2RenderingContext

  return {
    gl,
    controls,
    live,
    deletedCounts,
    doubleDeletes,
    uniform1fCalls,
    drawCalls: () => drawCount,
    resetDrawCalls: () => {
      drawCount = 0
    },
    totalLiveHandles: () =>
      live.shaders.size +
      live.programs.size +
      live.textures.size +
      live.framebuffers.size +
      live.renderbuffers.size +
      live.vaos.size +
      live.buffers.size,
    resetHandleTracking: () => {
      fboCheckCount = 0
      live.shaders.clear()
      live.programs.clear()
      live.textures.clear()
      live.framebuffers.clear()
      live.renderbuffers.clear()
      live.vaos.clear()
      live.buffers.clear()
    },
  }
}

interface Fake2DContext {
  globalCompositeOperation: string
  font: string
  letterSpacing: string
  textAlign: string
  textBaseline: string
  fillStyle: string
  readonly drawImage: ReturnType<typeof vi.fn>
  readonly clearRect: ReturnType<typeof vi.fn>
  readonly setTransform: ReturnType<typeof vi.fn>
  readonly save: ReturnType<typeof vi.fn>
  readonly scale: ReturnType<typeof vi.fn>
  readonly restore: ReturnType<typeof vi.fn>
  readonly measureText: ReturnType<typeof vi.fn>
  readonly fillText: ReturnType<typeof vi.fn>
  readonly filledLines: Array<{
    readonly text: string
    readonly x: number
    readonly y: number
    readonly font: string
    readonly fillStyle: string
  }>
}

function createFake2DContext(): Fake2DContext {
  const filledLines: Fake2DContext['filledLines'] = []
  const ctx: Fake2DContext = {
    globalCompositeOperation: 'source-over',
    font: '500 100px sans-serif',
    letterSpacing: '0px',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillStyle: '#000',
    drawImage: vi.fn(),
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    save: vi.fn(),
    scale: vi.fn(),
    restore: vi.fn(),
    measureText: vi.fn((text: string) => {
      const match = /(\d+(?:\.\d+)?)px/.exec(ctx.font)
      const px = match ? Number(match[1]) : 16
      return { width: text.length * px * 0.56 } as TextMetrics
    }),
    fillText: vi.fn((text: string, x: number, y: number) => {
      filledLines.push({ text, x, y, font: ctx.font, fillStyle: ctx.fillStyle })
    }),
    filledLines,
  }
  return ctx
}

function installCanvasMocks(
  presentCanvas: HTMLCanvasElement,
  glHarness: FakeGLHarness,
) {
  const presentCtx = createFake2DContext()
  const textCtx = createFake2DContext()
  const glCanvases: HTMLCanvasElement[] = []

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    function (this: HTMLCanvasElement, contextId: string) {
      if (contextId === 'webgl2') {
        glCanvases.push(this)
        return glHarness.gl as unknown as RenderingContext
      }
      if (contextId === '2d') {
        return (this === presentCanvas
          ? presentCtx
          : textCtx) as unknown as RenderingContext
      }
      return null
    } as HTMLCanvasElement['getContext'],
  )

  return {
    presentCtx,
    textCtx,
    getGLCanvas: () => glCanvases.at(-1) ?? null,
  }
}

const SAMPLE_FRAME: FrameContext = {
  now: 16,
  dt: 1 / 60,
}

const SAMPLE_INPUT: PaneFrameInput = {
  basinWidth: 800,
  basinHeight: 600,
  cups: [],
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('WebGL2 context & RenderTarget safety', () => {
  it('creates WebGL2 context with zero float extension probing on init or restore', () => {
    const harness = createFakeGL()
    const canvas = document.createElement('canvas')
    vi.spyOn(canvas, 'getContext').mockReturnValue(
      harness.gl as unknown as RenderingContext,
    )

    const onLost = vi.fn()
    const onRestored = vi.fn()
    const managed = createWebGL2Context(canvas, {
      onContextLost: onLost,
      onContextRestored: onRestored,
    })

    expect(managed).not.toBeNull()
    expect(harness.gl.getExtension).not.toHaveBeenCalled()
    expect(harness.gl.createTexture).not.toHaveBeenCalled()
    expect(harness.gl.createFramebuffer).not.toHaveBeenCalled()

    const lostEvent = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(lostEvent)
    expect(lostEvent.defaultPrevented).toBe(true)
    expect(managed?.isLost()).toBe(true)
    expect(onLost).toHaveBeenCalledTimes(1)

    canvas.dispatchEvent(new Event('webglcontextrestored'))
    expect(managed?.isLost()).toBe(false)
    expect(onRestored).toHaveBeenCalledTimes(1)
    expect(harness.gl.getExtension).not.toHaveBeenCalled()

    managed?.dispose()
    managed?.dispose()
  })

  it('cleans up texture and FBO when depth renderbuffer allocation fails', () => {
    const harness = createFakeGL({ failRenderbuffer: true })
    const rt = new RenderTarget(harness.gl, { depth: true })

    expect(() => rt.ensureSize(320, 200)).toThrow(GPUAllocationError)
    expect(rt.isAllocated()).toBe(false)
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.deletedCounts.textures).toBe(1)
    expect(harness.deletedCounts.framebuffers).toBe(1)
    expect(harness.doubleDeletes).toEqual([])

    rt.dispose()
    rt.dispose()
    expect(harness.doubleDeletes).toEqual([])
  })

  it('propagates non-allocation programming errors from createProgram untouched', () => {
    const harness = createFakeGL()
    vi.spyOn(harness.gl, 'compileShader').mockImplementation(() => {
      throw new TypeError('unexpected driver wrapper bug')
    })

    expect(() => createProgram(harness.gl, 'vs', 'fs', [])).toThrow(TypeError)
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
  })

  it('releases a linked program if a uniform lookup throws', () => {
    const harness = createFakeGL()
    vi.spyOn(harness.gl, 'getUniformLocation').mockImplementationOnce(() => {
      throw new TypeError('uniform lookup failed')
    })
    expect(() => createProgram(harness.gl, 'vs', 'fs', ['uSize'])).toThrow('uniform lookup failed')
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
  })
})

describe('PaneRenderer unified GPU lifetime & fallback', () => {
  it('disposes the pass if copying the finished image into the visible canvas fails', () => {
    const harness = createFakeGL()
    const canvas = document.createElement('canvas')
    const { presentCtx } = installCanvasMocks(canvas, harness)
    const renderer = new PaneRenderer(canvas)
    renderer.resize(800, 600, 1)
    presentCtx.drawImage.mockImplementationOnce(() => { throw new TypeError('copy failed') })
    expect(() => renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toThrow('copy failed')
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
  })

  it('releases every handle when the headline texture upload fails after a valid frame', () => {
    const harness = createFakeGL()
    const canvas = document.createElement('canvas')
    const { presentCtx } = installCanvasMocks(canvas, harness)
    const onWebGLStateChange = vi.fn()
    const renderer = new PaneRenderer(canvas, { onWebGLStateChange })
    renderer.resize(800, 600, 1)
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)
    harness.controls.throwOnTexImage2D = new GPUAllocationError('text upload failed')
    renderer.markFontsReady()
    expect(renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toBe(false)
    expect(renderer.isSupported()).toBe(false)
    expect(onWebGLStateChange.mock.calls).toEqual([[true], [false]])
    expect(presentCtx.drawImage).toHaveBeenCalledTimes(1)
    expect(harness.totalLiveHandles()).toBe(0)
    renderer.dispose()
    expect(harness.doubleDeletes).toEqual([])
  })

  it('repaints a moved cup once with reduced motion, then sleeps until the next change', () => {
    const harness = createFakeGL()
    const canvas = document.createElement('canvas')
    const { presentCtx } = installCanvasMocks(canvas, harness)
    const renderer = new PaneRenderer(canvas, { initialMode: { reducedMotion: true } })
    const cup = { id: 'about' as const, x: 122.4, y: 162, radius: 24.24, dragging: false }
    const input = { ...SAMPLE_INPUT, cups: [cup] }
    const step = () => renderer.stepAndRender(SAMPLE_FRAME, input)
    renderer.resize(800, 600, 1)
    step()
    for (let i = 0; i < 15; i++) expect(step()).toBe(false)
    expect(presentCtx.drawImage).toHaveBeenCalledTimes(1)
    cup.x += 120
    expect(step()).toBe(false)
    expect(step()).toBe(false)
    expect(presentCtx.drawImage).toHaveBeenCalledTimes(2)
    renderer.dispose()
  })

  it('cleans up a partial mesh if WebGL throws during buffer upload', () => {
    const harness = createFakeGL()
    const canvas = document.createElement('canvas')
    installCanvasMocks(canvas, harness)
    vi.spyOn(harness.gl, 'bufferData').mockImplementationOnce(() => { throw new TypeError('buffer bug') })
    expect(() => new PaneRenderer(canvas)).toThrow('buffer bug')
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
  })

  it('reuses the canopy between rain frames and refreshes immediately on resize and theme changes', () => {
    const harness = createFakeGL()
    const { gl } = harness
    const canvas = document.createElement('canvas')
    const { presentCtx } = installCanvasMocks(canvas, harness)
    const renderer = new PaneRenderer(canvas)
    renderer.resize(800, 600, 1)
    const step = (frame: number) => renderer.stepAndRender(
      { ...SAMPLE_FRAME, now: frame * 1000 / 60 },
      SAMPLE_INPUT,
    )
    for (let i = 1; i <= 60; i++) step(i)
    expect(presentCtx.drawImage).toHaveBeenCalledTimes(60)
    const canopyDraws = vi.mocked(gl.drawElementsInstanced).mock.calls.length
    expect(canopyDraws).toBeGreaterThanOrEqual(20)
    expect(canopyDraws).toBeLessThanOrEqual(21)

    renderer.resize(900, 600, 1)
    step(61)
    expect(gl.drawElementsInstanced).toHaveBeenCalledTimes(canopyDraws + 1)
    renderer.setMode({
      isDark: true, compact: false, docked: false, reducedMotion: false, basinRadius: 26,
    })
    step(62)
    expect(gl.drawElementsInstanced).toHaveBeenCalledTimes(canopyDraws + 2)
    renderer.dispose()
  })

  it('enables WebGL presentation only after the first valid frame blits and passes basinRadius/compact', () => {
    const harness = createFakeGL()
    const presentCanvas = document.createElement('canvas')
    const { presentCtx, textCtx } = installCanvasMocks(presentCanvas, harness)
    const onWebGLStateChange = vi.fn()

    const renderer = new PaneRenderer(presentCanvas, {
      initialMode: {
        isDark: false,
        docked: false,
        reducedMotion: false,
        compact: false,
        basinRadius: 26,
      },
      initialHeadline: {
        title: 'Studio',
        subtitle: 'Interactive systems built with precision',
        lang: 'en',
      },
      onWebGLStateChange,
    })

    expect(renderer.isSupported()).toBe(true)
    expect(onWebGLStateChange).not.toHaveBeenCalled()

    renderer.resize(800, 600, 1)
    expect(onWebGLStateChange).not.toHaveBeenCalled()
    expect(presentCtx.drawImage).not.toHaveBeenCalled()

    const keepRunning = renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)
    expect(keepRunning).toBe(true)
    expect(presentCtx.drawImage).toHaveBeenCalledTimes(1)
    expect(onWebGLStateChange).toHaveBeenCalledTimes(1)
    expect(onWebGLStateChange).toHaveBeenLastCalledWith(true)

    const initialRadiusCalls = harness.uniform1fCalls.filter(
      (call) => call.name === 'uRadius',
    )
    expect(initialRadiusCalls.at(-1)?.value).toBe(26)

    // Subsequent frame does not re-fire onWebGLStateChange(true)
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)
    expect(onWebGLStateChange).toHaveBeenCalledTimes(1)

    // Updating compact & basinRadius re-uploads text and updates uRadius
    const prevTextDraws = textCtx.fillText.mock.calls.length
    renderer.setMode({
      isDark: false,
      docked: false,
      reducedMotion: false,
      compact: true,
      basinRadius: 20,
    })
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)
    expect(textCtx.fillText.mock.calls.length).toBeGreaterThan(prevTextDraws)
    const updatedRadiusCalls = harness.uniform1fCalls.filter(
      (call) => call.name === 'uRadius',
    )
    expect(updatedRadiusCalls.at(-1)?.value).toBe(20)

    renderer.dispose()
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
  })

  it('cleans up partial depth allocation failure once, restores fallback, and stops rendering', () => {
    const harness = createFakeGL({ failRenderbuffer: true })
    const presentCanvas = document.createElement('canvas')
    const { presentCtx } = installCanvasMocks(presentCanvas, harness)
    const onWebGLStateChange = vi.fn()

    const renderer = new PaneRenderer(presentCanvas, { onWebGLStateChange })
    expect(renderer.isSupported()).toBe(true)
    expect(onWebGLStateChange).not.toHaveBeenCalled()

    // resize allocates normalRT, then fails at sceneRT depth renderbuffer
    renderer.resize(800, 600, 1)

    expect(renderer.isSupported()).toBe(false)
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
    expect(presentCtx.clearRect).toHaveBeenCalled()
    expect(onWebGLStateChange).toHaveBeenCalledTimes(1)
    expect(onWebGLStateChange).toHaveBeenCalledWith(false)

    // Subsequent frames are no-ops and do not repeat failing allocations
    harness.resetDrawCalls()
    expect(renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toBe(false)
    expect(renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toBe(false)
    expect(harness.drawCalls()).toBe(0)

    // Dispose after fallback does not double-delete any handle
    renderer.dispose()
    renderer.dispose()
    expect(harness.doubleDeletes).toEqual([])
  })

  it('falls back cleanly on incomplete blur target and keeps unrelated FrameScheduler tasks ticking', () => {
    // FBO check 1 = normalRT, check 2 = sceneRT, check 3 = first blur tier h
    const harness = createFakeGL({ failFramebufferAtCall: 3 })
    const presentCanvas = document.createElement('canvas')
    const { presentCtx } = installCanvasMocks(presentCanvas, harness)
    const onWebGLStateChange = vi.fn()

    let rafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const scheduler = new FrameScheduler({
      isHidden: () => false,
      requestFrame: (cb) => {
        const id = rafId++
        rafQueue.set(id, cb)
        return id
      },
      cancelFrame: (id) => {
        rafQueue.delete(id)
      },
    })

    const renderer = new PaneRenderer(presentCanvas, { onWebGLStateChange })
    // Resize happens inside a scheduler tick or beforehand — force lazy alloc in stepAndRender
    // by resizing while lost then restoring, OR direct resize failing cleanly:
    renderer.resize(800, 600, 1)

    expect(renderer.isSupported()).toBe(false)
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
    expect(presentCtx.clearRect).toHaveBeenCalled()
    expect(onWebGLStateChange).toHaveBeenCalledWith(false)

    let peerTicks = 0
    scheduler.register('webgl', (ctx) => renderer.stepAndRender(ctx, SAMPLE_INPUT))
    scheduler.register('physics', () => {
      peerTicks++
      return peerTicks < 3
    })

    const flush = (time: number) => {
      const entries = Array.from(rafQueue.entries())
      rafQueue.clear()
      for (const [, cb] of entries) cb(time)
    }

    flush(16)
    flush(32)
    flush(48)

    expect(peerTicks).toBe(3)
    expect(harness.drawCalls()).toBe(0)

    scheduler.dispose()
    renderer.dispose()
    expect(harness.doubleDeletes).toEqual([])
  })

  it('falls back cleanly on incomplete rain target inside renderRain and keeps FrameScheduler alive', () => {
    // FBO checks: 1 normalRT + 1 sceneRT + 8 blurTiers = 10; 11th is WaterPass.renderRain
    const harness = createFakeGL({ failFramebufferAtCall: 11 })
    const presentCanvas = document.createElement('canvas')
    const { presentCtx } = installCanvasMocks(presentCanvas, harness)
    const onWebGLStateChange = vi.fn()

    let rafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const scheduler = new FrameScheduler({
      isHidden: () => false,
      requestFrame: (cb) => {
        const id = rafId++
        rafQueue.set(id, cb)
        return id
      },
      cancelFrame: (id) => {
        rafQueue.delete(id)
      },
    })

    const renderer = new PaneRenderer(presentCanvas, { onWebGLStateChange })
    renderer.resize(800, 600, 1)
    expect(renderer.isSupported()).toBe(true)

    let peerTicks = 0
    scheduler.register('physics', () => {
      peerTicks++
      return peerTicks < 3
    })
    scheduler.register('webgl', (ctx) => renderer.stepAndRender(ctx, SAMPLE_INPUT))

    const flush = (time: number) => {
      const entries = Array.from(rafQueue.entries())
      rafQueue.clear()
      for (const [, cb] of entries) cb(time)
    }

    // Frame 1 hits incomplete rain target inside renderRain -> fallback without throwing
    flush(16)
    expect(renderer.isSupported()).toBe(false)
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
    expect(presentCtx.clearRect).toHaveBeenCalled()
    expect(presentCtx.drawImage).not.toHaveBeenCalled()
    expect(onWebGLStateChange).toHaveBeenCalledTimes(1)
    expect(onWebGLStateChange).toHaveBeenCalledWith(false)

    // Unrelated peer task continues ticking cleanly on subsequent frames
    harness.resetDrawCalls()
    flush(32)
    flush(48)
    expect(peerTicks).toBe(3)
    expect(harness.drawCalls()).toBe(0)

    scheduler.dispose()
    renderer.dispose()
    expect(harness.doubleDeletes).toEqual([])
  })

  it('falls back cleanly when shader compilation fails during construction', () => {
    const harness = createFakeGL({ failShaderCompile: true })
    const presentCanvas = document.createElement('canvas')
    installCanvasMocks(presentCanvas, harness)
    const onWebGLStateChange = vi.fn()

    const renderer = new PaneRenderer(presentCanvas, { onWebGLStateChange })
    expect(renderer.isSupported()).toBe(false)
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
    expect(onWebGLStateChange).toHaveBeenCalledTimes(1)
    expect(onWebGLStateChange).toHaveBeenCalledWith(false)
    expect(renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toBe(false)

    renderer.dispose()
    expect(harness.doubleDeletes).toEqual([])
  })

  it('does NOT swallow programming errors (TypeError) in construction, resize, or render', () => {
    // 1. TypeError during construction propagates and cleans up all partial allocations
    const ctorHarness = createFakeGL({
      throwOnCreateVao: new TypeError('vao bug in ctor'),
    })
    const ctorCanvas = document.createElement('canvas')
    installCanvasMocks(ctorCanvas, ctorHarness)

    expect(() => new PaneRenderer(ctorCanvas)).toThrow(
      new TypeError('vao bug in ctor'),
    )
    expect(ctorHarness.totalLiveHandles()).toBe(0)
    expect(ctorHarness.doubleDeletes).toEqual([])

    vi.restoreAllMocks()

    // 2. TypeError during resize propagates
    const resizeHarness = createFakeGL()
    const resizeCanvas = document.createElement('canvas')
    installCanvasMocks(resizeCanvas, resizeHarness)
    const resizeRenderer = new PaneRenderer(resizeCanvas)
    resizeHarness.controls.throwOnTexImage2D = new TypeError('tex bug in resize')

    expect(() => resizeRenderer.resize(800, 600, 1)).toThrow(
      new TypeError('tex bug in resize'),
    )
    resizeRenderer.dispose()

    vi.restoreAllMocks()

    // 3. TypeError during stepAndRender propagates
    const renderHarness = createFakeGL()
    const renderCanvas = document.createElement('canvas')
    installCanvasMocks(renderCanvas, renderHarness)
    const renderRenderer = new PaneRenderer(renderCanvas)
    renderRenderer.resize(800, 600, 1)
    renderHarness.controls.throwOnUniform2f = new TypeError('uniform bug in render')

    expect(() => renderRenderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toThrow(
      new TypeError('uniform bug in render'),
    )
    renderRenderer.dispose()
  })

  it('handles context loss and successful restore, enabling presentation only after restored frame blits', () => {
    const harness = createFakeGL()
    const presentCanvas = document.createElement('canvas')
    const { presentCtx, getGLCanvas } = installCanvasMocks(presentCanvas, harness)
    const onWebGLStateChange = vi.fn()
    const onNeedsFrame = vi.fn()

    const renderer = new PaneRenderer(presentCanvas, {
      onWebGLStateChange,
      onNeedsFrame,
    })
    renderer.resize(800, 600, 1)
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)

    expect(onWebGLStateChange.mock.calls).toEqual([[true]])
    expect(presentCtx.drawImage).toHaveBeenCalledTimes(1)

    // Context lost: clears 2D canvas and hides WebGL presentation
    const glCanvas = getGLCanvas()
    expect(glCanvas).not.toBeNull()
    harness.controls.lost = true
    glCanvas!.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))

    expect(onWebGLStateChange.mock.calls).toEqual([[true], [false]])
    expect(presentCtx.clearRect).toHaveBeenCalledTimes(1)
    expect(renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toBe(false)

    // Context restored: reallocates resources and wakes scheduler, but does NOT re-enable yet
    harness.resetHandleTracking()
    harness.controls.lost = false
    glCanvas!.dispatchEvent(new Event('webglcontextrestored'))

    expect(onNeedsFrame).toHaveBeenCalledTimes(1)
    expect(onWebGLStateChange.mock.calls).toEqual([[true], [false]])
    expect(presentCtx.drawImage).toHaveBeenCalledTimes(1)

    // Restored frame renders and blits -> now presentation turns back on
    expect(renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toBe(true)
    expect(presentCtx.drawImage).toHaveBeenCalledTimes(2)
    expect(onWebGLStateChange.mock.calls).toEqual([[true], [false], [true]])

    renderer.dispose()
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
  })

  it('falls back cleanly when context restore fails with an expected GPU failure', () => {
    const harness = createFakeGL()
    const presentCanvas = document.createElement('canvas')
    const { presentCtx, getGLCanvas } = installCanvasMocks(presentCanvas, harness)
    const onWebGLStateChange = vi.fn()
    const onNeedsFrame = vi.fn()

    const renderer = new PaneRenderer(presentCanvas, {
      onWebGLStateChange,
      onNeedsFrame,
    })
    renderer.resize(800, 600, 1)
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)
    expect(onWebGLStateChange.mock.calls).toEqual([[true]])

    // Context lost
    const glCanvas = getGLCanvas()!
    harness.controls.lost = true
    glCanvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    expect(onWebGLStateChange.mock.calls).toEqual([[true], [false]])

    // Context restored, but depth allocation fails during restore
    harness.resetHandleTracking()
    harness.controls.lost = false
    harness.controls.failRenderbuffer = true
    glCanvas.dispatchEvent(new Event('webglcontextrestored'))

    expect(renderer.isSupported()).toBe(false)
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
    expect(onNeedsFrame).not.toHaveBeenCalled()
    expect(onWebGLStateChange.mock.calls).toEqual([[true], [false]])
    expect(presentCtx.clearRect).toHaveBeenCalled()
    expect(renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)).toBe(false)

    renderer.dispose()
    expect(harness.doubleDeletes).toEqual([])
  })

  it('makes double dispose() completely idempotent with zero duplicate deletes', () => {
    const harness = createFakeGL()
    const presentCanvas = document.createElement('canvas')
    installCanvasMocks(presentCanvas, harness)

    const renderer = new PaneRenderer(presentCanvas)
    renderer.resize(800, 600, 1)
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)

    expect(harness.totalLiveHandles()).toBeGreaterThan(0)
    renderer.dispose()

    const snapshot = { ...harness.deletedCounts }
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])

    renderer.dispose()
    expect(harness.deletedCounts).toEqual(snapshot)
    expect(harness.doubleDeletes).toEqual([])
    expect(renderer.isSupported()).toBe(false)
  })

  it('keeps GlassPane dataset.webglActive false until the first valid frame renders', () => {
    const harness = createFakeGL()
    const presentCtx = createFake2DContext()
    const textCtx = createFake2DContext()

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      function (this: HTMLCanvasElement, contextId: string) {
        if (contextId === 'webgl2') {
          return harness.gl as unknown as RenderingContext
        }
        if (contextId === '2d') {
          return (this.classList.contains('glass-pane-canvas')
            ? presentCtx
            : textCtx) as unknown as RenderingContext
        }
        return null
      } as HTMLCanvasElement['getContext'],
    )

    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 828,
      height: 600,
      top: 0,
      left: 0,
      right: 828,
      bottom: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    let rafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const scheduler = new FrameScheduler({
      isHidden: () => false,
      requestFrame: (cb) => {
        const id = rafId++
        rafQueue.set(id, cb)
        return id
      },
      cancelFrame: (id) => {
        rafQueue.delete(id)
      },
    })

    const input: PaneFrameInput = { basinWidth: 828, basinHeight: 600, cups: [] }

    const { container, unmount } = render(
      createElement(GlassPane, {
        theme: 'light',
        docked: false,
        reducedMotion: false,
        compact: false,
        basinRadius: 26,
        headline: { title: 'Andy', subtitle: 'Builder', lang: 'en' },
        input,
        scheduler,
      }),
    )

    const canvas = container.querySelector('canvas')!
    expect(canvas.dataset.webglActive).toBe('false')
    expect(presentCtx.drawImage).not.toHaveBeenCalled()

    // Flush the first scheduled frame -> blits and activates WebGL presentation
    act(() => {
      const entries = Array.from(rafQueue.entries())
      rafQueue.clear()
      for (const [, cb] of entries) cb(16)
    })

    expect(presentCtx.drawImage).toHaveBeenCalledTimes(1)
    expect(canvas.dataset.webglActive).toBe('true')

    unmount()
    scheduler.dispose()
    expect(harness.totalLiveHandles()).toBe(0)
    expect(harness.doubleDeletes).toEqual([])
  })

  it('re-uploads embedded headline typography when setHeadline changes and ignores identical specs', () => {
    const harness = createFakeGL()
    const presentCanvas = document.createElement('canvas')
    const { textCtx } = installCanvasMocks(presentCanvas, harness)

    const renderer = new PaneRenderer(presentCanvas, {
      initialHeadline: { title: "Hi, I'm Andy.", subtitle: 'Full-stack developer.', lang: 'en' },
    })
    renderer.resize(800, 600, 1)
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)
    const initialDraws = textCtx.filledLines.length
    expect(initialDraws).toBeGreaterThan(0)

    // Identical headline is a no-op
    renderer.setHeadline({ title: "Hi, I'm Andy.", subtitle: 'Full-stack developer.', lang: 'en' })
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)
    expect(textCtx.filledLines.length).toBe(initialDraws)

    // Distinct headline triggers text re-rasterization
    renderer.setHeadline({ title: '你好，我是 Andy。', subtitle: '全栈开发者。', lang: 'zh' })
    renderer.stepAndRender(SAMPLE_FRAME, SAMPLE_INPUT)
    expect(textCtx.filledLines.length).toBeGreaterThan(initialDraws)

    renderer.dispose()
  })
})

describe('basinTextTexture compact layout policy', () => {
  const headline = {
    title: "Hi, I'm Andy.",
    subtitle: 'Designing thoughtful interactive interfaces and resilient frontend systems',
    lang: 'en' as const,
  }

  function renderHeadline(cssW: number, cssH: number, compact: boolean) {
    const canvas = document.createElement('canvas')
    const ctx = createFake2DContext()
    vi.spyOn(canvas, 'getContext').mockReturnValue(
      ctx as unknown as RenderingContext,
    )
    paintBasinHeadlineCanvas(canvas, cssW, cssH, cssW, cssH, headline, compact)
    return ctx.filledLines
  }

  it('uploads only the central text region without shifting an odd-sized pane', () => {
    const canvas = document.createElement('canvas')
    const ctx = createFake2DContext()
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as RenderingContext)
    paintBasinHeadlineCanvas(canvas, 2161, 1351, 1441, 901, headline)
    expect(canvas.width * canvas.height).toBeLessThan(2161 * 1351 / 5)
    expect(canvas.width % 2).toBe(1)
    expect(canvas.height % 2).toBe(1)
    expect(ctx.setTransform).toHaveBeenCalledWith(
      2161 / 1441, 0, 0, 1351 / 901, (canvas.width - 2161) / 2, (canvas.height - 1351) / 2,
    )
  })

  it('keeps desktop layout at inner cssW = 828 (860px window) when compact is false vs compact layout at 859px', () => {
    const desktopAt860 = renderHeadline(828, 800, false)
    const compactAt859 = renderHeadline(827, 800, true)

    // Desktop mode at window 860px (inner 828px) uses desktop centering (-6px),
    // whereas compact mode at window 859px shifts the headline upward (-60px) above lower cups.
    const desktopTitleY = desktopAt860[0]!.y
    const compactTitleY = compactAt859[0]!.y
    expect(desktopTitleY - compactTitleY).toBeGreaterThan(40)

    // Desktop stays 2 subtitle lines (title + 2 = 3 lines); compact caps subtitle font <= 18px
    expect(desktopAt860).toHaveLength(3)
    const compactSubFontPx = Number(
      /(\d+(?:\.\d+)?)px/.exec(compactAt859[1]!.font)?.[1] ?? 0,
    )
    expect(compactSubFontPx).toBeLessThanOrEqual(18)
  })

  it('wraps long English subtitles to 3 lines on narrow compact phones and disables compact shift in landscape', () => {
    const narrowPhone = renderHeadline(358, 740, true)
    // Title + 3 subtitle lines
    expect(narrowPhone).toHaveLength(4)

    const landscapeCompact = renderHeadline(660, 380, true)
    const landscapeDesktop = renderHeadline(660, 380, false)
    // Landscape (cssH < 440 && cssW >= 440) overrides compactLayout to false
    expect(landscapeCompact).toEqual(landscapeDesktop)
  })
})
