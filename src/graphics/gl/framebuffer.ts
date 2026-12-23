type RenderTargetFormat = 'rgba8' | 'r16f'

interface RenderTargetOptions {
  readonly format?: RenderTargetFormat
  readonly filter?: 'linear' | 'nearest'
}

export class RenderTarget {
  private readonly gl: WebGL2RenderingContext
  private readonly format: RenderTargetFormat
  private readonly filter: 'linear' | 'nearest'
  private fbo: WebGLFramebuffer | null = null
  private tex: WebGLTexture | null = null
  private w = 0
  private h = 0

  constructor(gl: WebGL2RenderingContext, options: RenderTargetOptions = {}) {
    this.gl = gl
    this.format = options.format ?? 'rgba8'
    this.filter = options.filter ?? 'linear'
  }

  get width(): number {
    return this.w
  }

  get height(): number {
    return this.h
  }

  get texture(): WebGLTexture | null {
    return this.tex
  }

  isAllocated(): boolean {
    return this.fbo !== null && this.tex !== null && this.w > 0 && this.h > 0
  }

  ensureSize(width: number, height: number): boolean {
    const nw = Math.max(2, Math.round(width))
    const nh = Math.max(2, Math.round(height))
    if (this.isAllocated() && this.w === nw && this.h === nh) {
      return false
    }

    const gl = this.gl
    const isFirstAlloc = this.ensureHandles(gl)
    this.allocateTextureStorage(gl, nw, nh, isFirstAlloc)
    this.attachAndVerify(gl, isFirstAlloc)

    this.w = nw
    this.h = nh
    return true
  }

  bind(): void {
    if (!this.fbo) return
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbo)
    this.gl.viewport(0, 0, this.w, this.h)
  }

  clear(r = 0, g = 0, b = 0, a = 0): void {
    if (!this.fbo) return
    this.bind()
    this.gl.clearColor(r, g, b, a)
    this.gl.clear(this.gl.COLOR_BUFFER_BIT)
  }

  dispose(): void {
    if (this.fbo) {
      this.gl.deleteFramebuffer(this.fbo)
      this.fbo = null
    }
    if (this.tex) {
      this.gl.deleteTexture(this.tex)
      this.tex = null
    }
    this.w = 0
    this.h = 0
  }

  private ensureHandles(gl: WebGL2RenderingContext): boolean {
    const isFirstAlloc = !this.tex || !this.fbo
    if (!this.tex) {
      this.tex = gl.createTexture()
      if (!this.tex) throw new Error('Failed to allocate RenderTarget texture')
    }
    if (!this.fbo) {
      this.fbo = gl.createFramebuffer()
      if (!this.fbo) {
        gl.deleteTexture(this.tex)
        this.tex = null
        throw new Error('Failed to allocate RenderTarget framebuffer')
      }
    }
    return isFirstAlloc
  }

  private allocateTextureStorage(
    gl: WebGL2RenderingContext,
    nw: number,
    nh: number,
    isFirstAlloc: boolean,
  ): void {
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    if (isFirstAlloc) {
      const glFilter = this.filter === 'nearest' ? gl.NEAREST : gl.LINEAR
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, glFilter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, glFilter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }
    if (this.format === 'r16f') {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, nw, nh, 0, gl.RED, gl.HALF_FLOAT, null)
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, nw, nh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    }
  }

  private attachAndVerify(gl: WebGL2RenderingContext, isFirstAlloc: boolean): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    if (isFirstAlloc) {
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        this.tex,
        0,
      )
    }
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, null)

    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      this.dispose()
      throw new Error(`Incomplete WebGL2 framebuffer (${this.format}): 0x${status.toString(16)}`)
    }
  }
}

export class PingPongTarget {
  private front: RenderTarget
  private back: RenderTarget

  constructor(gl: WebGL2RenderingContext, options: RenderTargetOptions = {}) {
    this.front = new RenderTarget(gl, options)
    this.back = new RenderTarget(gl, options)
  }

  get read(): RenderTarget {
    return this.front
  }

  get write(): RenderTarget {
    return this.back
  }

  isAllocated(): boolean {
    return this.front.isAllocated() && this.back.isAllocated()
  }

  ensureSize(width: number, height: number): boolean {
    const a = this.front.ensureSize(width, height)
    const b = this.back.ensureSize(width, height)
    if (a || b) {
      this.clearAll()
      return true
    }
    return false
  }

  clearAll(): void {
    this.front.clear(0, 0, 0, 0)
    this.back.clear(0, 0, 0, 0)
  }

  swap(): void {
    const prev = this.front
    this.front = this.back
    this.back = prev
  }

  dispose(): void {
    this.front.dispose()
    this.back.dispose()
  }
}
