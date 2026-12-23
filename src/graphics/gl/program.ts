import { GPUAllocationError } from './framebuffer'

export interface CompiledProgram<U extends string = string> {
  readonly program: WebGLProgram
  readonly uniforms: Readonly<Record<U, WebGLUniformLocation | null>>
  use(): void
  dispose(): void
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) {
    throw new GPUAllocationError('Failed to allocate WebGLShader')
  }
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'Unknown shader compile error'
    gl.deleteShader(shader)
    throw new GPUAllocationError(`Shader compile error: ${log}`)
  }
  return shader
}

function linkShaderProgram(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string,
): WebGLProgram {
  let vs: WebGLShader | null = null
  let fs: WebGLShader | null = null
  let program: WebGLProgram | null = null

  try {
    vs = compileShader(gl, gl.VERTEX_SHADER, vsSource)
    fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource)
    program = gl.createProgram()
    if (!program) throw new GPUAllocationError('Failed to allocate WebGLProgram')

    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)

    gl.deleteShader(vs)
    gl.deleteShader(fs)
    vs = null
    fs = null

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? 'Unknown program link error'
      gl.deleteProgram(program)
      program = null
      throw new GPUAllocationError(`Program link error: ${log}`)
    }
    return program
  } catch (error) {
    if (vs) gl.deleteShader(vs)
    if (fs) gl.deleteShader(fs)
    if (program) gl.deleteProgram(program)
    throw error
  }
}

function bindStaticSamplers<U extends string>(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  uniforms: Readonly<Record<U, WebGLUniformLocation | null>>,
  staticSamplers: Partial<Record<U, number>>,
): void {
  gl.useProgram(program)
  for (const [name, unit] of Object.entries(staticSamplers) as Array<[U, number | undefined]>) {
    if (unit === undefined) continue
    const loc = uniforms[name]
    if (loc !== null) gl.uniform1i(loc, unit)
  }
  gl.useProgram(null)
}

export function createProgram<U extends string>(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string,
  uniformNames: readonly U[],
  staticSamplers?: Partial<Record<U, number>>,
): CompiledProgram<U> {
  const compiledProgram = linkShaderProgram(gl, vsSource, fsSource)
  const uniforms = {} as Record<U, WebGLUniformLocation | null>
  for (const name of uniformNames) {
    uniforms[name] = gl.getUniformLocation(compiledProgram, name)
  }
  if (staticSamplers) {
    bindStaticSamplers(gl, compiledProgram, uniforms, staticSamplers)
  }

  let disposed = false
  return {
    program: compiledProgram,
    uniforms,
    use() {
      if (!disposed) gl.useProgram(compiledProgram)
    },
    dispose() {
      if (disposed) return
      disposed = true
      gl.deleteProgram(compiledProgram)
    },
  }
}
