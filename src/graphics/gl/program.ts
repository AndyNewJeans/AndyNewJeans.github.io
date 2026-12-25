import { GPUAllocationError } from './framebuffer'
import { createResources } from './resources'

function compileShaders(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  return createResources(({ handle }) => {
    const compile = (type: number, source: string) => {
      const shader = handle(gl.createShader(type), s => gl.deleteShader(s), 'Failed to allocate WebGLShader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new GPUAllocationError(`Shader compile error: ${gl.getShaderInfoLog(shader) ?? 'unknown'}`)
      }
      return shader
    }
    return { vs: compile(gl.VERTEX_SHADER, vertex), fs: compile(gl.FRAGMENT_SHADER, fragment) }
  })
}

function bindStaticSamplers<U extends string>(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  uniforms: Record<U, WebGLUniformLocation | null>,
  samplers: Partial<Record<U, number>>,
) {
  gl.useProgram(program)
  try {
    for (const name in samplers) {
      const unit = samplers[name]
      const location = uniforms[name]
      if (location !== null && unit !== undefined) gl.uniform1i(location, unit)
    }
  } finally {
    gl.useProgram(null)
  }
}

export function createProgram<U extends string>(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
  uniformNames: readonly U[],
  staticSamplers?: Partial<Record<U, number>>,
) {
  // Shaders are temporary. Only the linked program belongs to the render pass.
  const shaders = compileShaders(gl, vertex, fragment)
  try {
    return createResources(({ handle }) => {
      const program = handle(gl.createProgram(), p => gl.deleteProgram(p), 'Failed to allocate WebGLProgram')
      gl.attachShader(program, shaders.vs)
      gl.attachShader(program, shaders.fs)
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new GPUAllocationError(`Program link error: ${gl.getProgramInfoLog(program) ?? 'unknown'}`)
      }
      const uniforms = {} as Record<U, WebGLUniformLocation | null>
      for (const name of uniformNames) uniforms[name] = gl.getUniformLocation(program, name)
      if (staticSamplers) bindStaticSamplers(gl, program, uniforms, staticSamplers)
      return { uniforms, use: () => gl.useProgram(program) }
    })
  } finally {
    shaders.dispose()
  }
}
