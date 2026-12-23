export interface GLCapabilities {
  readonly colorBufferFloat: boolean
  readonly colorBufferHalfFloat: boolean
  readonly floatLinear: boolean
  readonly r16fRenderable: boolean
}

export interface GLContextLifecycle {
  readonly onContextLost?: () => void
  readonly onContextRestored?: () => void
}

export interface ManagedGLContext {
  readonly canvas: HTMLCanvasElement
  readonly gl: WebGL2RenderingContext
  readonly capabilities: GLCapabilities
  isLost(): boolean
  dispose(): void
}

function probeR16FRenderable(gl: WebGL2RenderingContext): boolean {
  const tex = gl.createTexture()
  const fbo = gl.createFramebuffer()
  if (!tex || !fbo) {
    if (tex) gl.deleteTexture(tex)
    if (fbo) gl.deleteFramebuffer(fbo)
    return false
  }

  let ok = false
  try {
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 2, 2, 0, gl.RED, gl.HALF_FLOAT, null)

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
  } catch {
    ok = false
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.deleteFramebuffer(fbo)
    gl.deleteTexture(tex)
  }

  return ok
}

export function queryGLCapabilities(gl: WebGL2RenderingContext): GLCapabilities {
  const colorBufferFloat = Boolean(gl.getExtension('EXT_color_buffer_float'))
  const colorBufferHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_half_float'))
  const floatLinear = Boolean(gl.getExtension('OES_texture_float_linear'))
  const r16fRenderable =
    (colorBufferFloat || colorBufferHalfFloat) && probeR16FRenderable(gl)

  return {
    colorBufferFloat,
    colorBufferHalfFloat,
    floatLinear,
    r16fRenderable,
  }
}

export function createWebGL2Context(
  canvas: HTMLCanvasElement,
  lifecycle: GLContextLifecycle = {},
): ManagedGLContext | null {
  let gl: WebGL2RenderingContext | null = null
  try {
    gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    })
  } catch {
    return null
  }

  if (!gl) return null

  let lost = gl.isContextLost()
  let capabilities = lost
    ? {
        colorBufferFloat: false,
        colorBufferHalfFloat: false,
        floatLinear: false,
        r16fRenderable: false,
      }
    : queryGLCapabilities(gl)

  const handleContextLost = (event: Event) => {
    event.preventDefault()
    lost = true
    lifecycle.onContextLost?.()
  }

  const handleContextRestored = () => {
    lost = false
    capabilities = queryGLCapabilities(gl)
    lifecycle.onContextRestored?.()
  }

  canvas.addEventListener('webglcontextlost', handleContextLost, false)
  canvas.addEventListener('webglcontextrestored', handleContextRestored, false)

  let disposed = false

  return {
    canvas,
    gl,
    get capabilities() {
      return capabilities
    },
    isLost() {
      return lost || gl.isContextLost()
    },
    dispose() {
      if (disposed) return
      disposed = true
      canvas.removeEventListener('webglcontextlost', handleContextLost, false)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored, false)
    },
  }
}
