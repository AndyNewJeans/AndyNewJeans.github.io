export interface GLContextLifecycle {
  readonly onContextLost?: () => void
  readonly onContextRestored?: () => void
}

export interface ManagedGLContext {
  readonly canvas: HTMLCanvasElement
  readonly gl: WebGL2RenderingContext
  isLost(): boolean
  dispose(): void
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

  const handleContextLost = (event: Event) => {
    event.preventDefault()
    lost = true
    lifecycle.onContextLost?.()
  }

  const handleContextRestored = () => {
    lost = false
    lifecycle.onContextRestored?.()
  }

  canvas.addEventListener('webglcontextlost', handleContextLost, false)
  canvas.addEventListener('webglcontextrestored', handleContextRestored, false)

  let disposed = false

  return {
    canvas,
    gl,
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
