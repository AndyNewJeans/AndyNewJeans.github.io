import { useEffect, useRef } from 'react'
import type { ResolvedTheme } from '@/lib/theme'

export interface ClarityToyPoint {
  nx: number
  ny: number
  rx: number
  ry: number
  dragging: boolean
}

export interface GardenInputState {
  pointerNx: number
  pointerNy: number
  prevPointerNx: number
  prevPointerNy: number
  pointerInside: boolean
  pointerMoved: boolean
  toys: ClarityToyPoint[]
}

interface WiredGlassGardenProps {
  theme: ResolvedTheme
  docked: boolean
  reducedMotion: boolean
  inputRef: React.MutableRefObject<GardenInputState>
}

const FULLSCREEN_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`

// Pass 1 (cached on resize): Smooth-Voronoi hammered glass micro-pebble tangent normal map
// Matched closely to Glass Garden / @neilsonks micro-pebble frequency & finite-difference slope
const NORMAL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uAspect;
out vec4 fragColor;

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash22(i).x, hash22(i + vec2(1.0, 0.0)).x, u.x),
    mix(hash22(i + vec2(0.0, 1.0)).x, hash22(i + vec2(1.0, 1.0)).x, u.x),
    u.y
  );
}

float pebble(vec2 p) {
  vec2 cell = floor(p);
  vec2 local = fract(p);
  float dist = 2.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 neighbor = vec2(float(x), float(y));
      vec2 delta = neighbor + 0.15 + 0.70 * hash22(cell + neighbor) - local;
      float cand = dot(delta, delta);
      // Polynomial smooth minimum rounds the Voronoi borders into real hammered glass pebbles
      float h = max(0.18 - abs(dist - cand), 0.0) / 0.18;
      dist = min(dist, cand) - h * h * 0.045;
    }
  }
  return dist;
}

float heightAt(vec2 p) {
  vec2 warp = vec2(noise(p * 23.0), noise(p * 23.0 + 9.7)) - 0.5;
  vec2 q = p + warp * 0.009;
  vec2 rot = mat2(0.8, -0.6, 0.6, 0.8) * q;
  return pebble(rot * 210.0) * 0.25 + noise(q * 320.0) * 0.48 + noise(rot * 540.0) * 0.27;
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float e = 0.0007;
  vec2 slope = vec2(
    heightAt(p + vec2(e, 0.0)) - heightAt(p - vec2(e, 0.0)),
    heightAt(p + vec2(0.0, e)) - heightAt(p - vec2(0.0, e))
  );
  vec3 N = normalize(vec3(-slope * 0.58, 1.0));
  fragColor = vec4(N * 0.5 + 0.5, 1.0);
}
`

// Pass 2: Deep sunlit-to-shaded conservatory lighting + aspect-correct swaying foliage + optical depth
const SCENE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uFar;
uniform sampler2D uNear;
uniform vec2 uView;
uniform float uAspect;
uniform float uTime;
uniform float uDark;
out vec4 fragColor;

vec2 coverUv(vec2 uv) {
  float imageAspect = 1600.0 / 1400.0;
  vec2 scale = vec2(min(1.0, uAspect / imageAspect), min(1.0, imageAspect / uAspect));
  return (uv - 0.5) * scale * 0.72 + 0.5;
}

void main() {
  vec2 p = coverUv(vUv);

  // Gentle organic conservatory breeze sway
  float swayFarX = sin(uTime * 0.48 + p.y * 2.5 + p.x * 1.4) * 0.0042 * (0.3 + p.y * 0.7);
  float swayFarY = cos(uTime * 0.36 + p.x * 2.1) * 0.0024;
  float swayNearX = sin(uTime * 0.65 + p.y * 3.0 + 1.1) * 0.0068 * (0.3 + p.y * 0.7);
  float swayNearY = cos(uTime * 0.50 + p.x * 2.6 + 0.5) * 0.0032;

  float windowLight = 1.0 - smoothstep(0.05, 0.92, p.x + 0.18 * (1.0 - p.y));

  // Day: Exact Glass Garden dramatic sunlit upper-left olive-gold sweeping into deep forest shadow on right
  vec3 dayColor = mix(vec3(0.018, 0.064, 0.044), vec3(0.77, 0.80, 0.65), windowLight);
  float dayHaze = exp(-length((p - vec2(0.20, 0.68)) * vec2(2.2, 1.4)) * 2.3);
  dayColor += dayHaze * vec3(0.20, 0.19, 0.12);

  // Night: Clean moonlit architectural slate-blue conservatory (matches #363940 desk with zero muddy brown)
  vec3 nightColor = mix(vec3(0.022, 0.044, 0.068), vec3(0.27, 0.39, 0.50), windowLight);
  float nightHaze = exp(-length((p - vec2(0.22, 0.68)) * vec2(2.1, 1.4)) * 2.2);
  nightColor += nightHaze * vec3(0.11, 0.17, 0.23);

  vec3 color = mix(dayColor, nightColor, uDark);

  vec2 farUv = clamp(p + uView * 0.018 + vec2(swayFarX, swayFarY), vec2(0.002), vec2(0.998));
  vec2 nearUv = clamp(p + uView * 0.035 + vec2(swayNearX, swayNearY), vec2(0.002), vec2(0.998));

  vec4 farLeaves = texture(uFar, farUv);
  vec4 nearLeaves = texture(uNear, nearUv);

  vec3 farTint = mix(vec3(0.63, 0.74, 0.58), vec3(0.28, 0.46, 0.56), uDark);
  vec3 nearTint = mix(vec3(0.80, 0.92, 0.68), vec3(0.38, 0.62, 0.68), uDark);

  color = mix(color, farLeaves.rgb * farTint, farLeaves.a * 0.72);
  color = mix(color, nearLeaves.rgb * nearTint, nearLeaves.a * 0.92);

  // Subtle lower-mid bounced leaf glow
  float bounce = exp(-length((p - vec2(0.40, 0.25)) * vec2(3.0, 2.0)) * 2.0);
  color += bounce * mix(vec3(0.065, 0.085, 0.025), vec3(0.028, 0.058, 0.082), uDark);

  // Authored optical layer distances: distant window (0.95), far vines (0.72), near leaves (0.20)
  float depth = mix(0.95, 0.72, farLeaves.a * 0.72);
  depth = mix(depth, 0.20, nearLeaves.a * 0.92);
  fragColor = vec4(color, depth);
}
`

// Pass 3: Separable 5-tap Gaussian blur pyramid
const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uStep;
out vec4 fragColor;

void main() {
  vec4 sum = texture(uSource, vUv) * 0.2270270270;
  sum += texture(uSource, vUv + uStep * 1.3846153846) * 0.3162162162;
  sum += texture(uSource, vUv - uStep * 1.3846153846) * 0.3162162162;
  sum += texture(uSource, vUv + uStep * 3.2307692308) * 0.0702702703;
  sum += texture(uSource, vUv - uStep * 3.2307692308) * 0.0702702703;
  fragColor = sum;
}
`

// Pass 4: Exact Glass Garden wired hammered glass + GGX specular + Option B condensation-wipe clarity
const GLASS_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBackground;
uniform sampler2D uBlur1;
uniform sampler2D uBlur2;
uniform sampler2D uBlur3;
uniform sampler2D uNormal;
uniform sampler2D uClarity;
uniform vec2 uResolution;
uniform vec2 uView;
uniform float uDark;
uniform float uDocked;
out vec4 fragColor;

const float PI = 3.14159265359;

vec3 sampleGlass(vec2 uv, float level) {
  uv = clamp(uv, vec2(0.002), vec2(0.998));
  if (level < 1.0) return mix(texture(uBackground, uv).rgb, texture(uBlur1, uv).rgb, level);
  if (level < 2.0) return mix(texture(uBlur1, uv).rgb, texture(uBlur2, uv).rgb, level - 1.0);
  return mix(texture(uBlur2, uv).rgb, texture(uBlur3, uv).rgb, level - 2.0);
}

float distributionGGX(float ndh, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(PI * denom * denom, 0.00001);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 metric = vec2(aspect, 1.0);
  vec2 p = (uv - 0.5) * metric;

  // Interactive condensation-wipe & dragged-toy clarity lens (0 = authentic Glass Garden frost, 1 = crystal-clear wiped glass)
  float clarity = texture(uClarity, uv).r * (1.0 - uDocked * 0.90);
  float claritySmooth = smoothstep(0.04, 0.88, clarity);

  vec3 N = normalize(texture(uNormal, uv).rgb * 2.0 - 1.0);

  // Glass Garden baseline (roughness 0.52, refraction 0.85) dropping to crystal-clear 0.03 where wiped
  float effRough = mix(0.52, 0.03, claritySmooth * 0.94);
  float effRefract = mix(0.85, 0.16, claritySmooth * 0.88);

  vec2 offset = N.xy * 0.027 * effRefract / metric;
  vec2 refracted = clamp(uv + offset, vec2(0.002), vec2(0.998));

  float dist = texture(uBackground, refracted).a;
  float level = clamp(effRough * (0.40 + 2.90 * pow(dist, 0.72)), 0.0, 3.0);

  // Subtle physical chromatic separation along the hammered glass normal
  float disp = mix(0.025, 0.008, claritySmooth);
  vec3 transmitted = vec3(
    sampleGlass(uv + offset * (1.0 + disp), level).r,
    sampleGlass(refracted, level).g,
    sampleGlass(uv + offset * (1.0 - disp), level).b
  );

  // Fine architectural embedded wire mesh (*106 scale, sealed behind the front pebble bumps)
  vec2 wirePosition = (p + N.xy * 0.006 * effRefract + uView * 0.0015) * 106.0;
  vec2 cell = abs(fract(wirePosition - 0.5) - 0.5);
  vec2 aa = max(fwidth(wirePosition), vec2(0.001));
  vec2 wire = 1.0 - smoothstep(vec2(0.025) - aa * 0.5, vec2(0.025) + aa * 0.5, cell);
  float mesh = max(wire.x, wire.y);
  vec3 wireColor = mix(vec3(0.12, 0.17, 0.11), vec3(0.54, 0.68, 0.80), uDark);
  float wireAlpha = mix(0.27, 0.16, uDark);
  transmitted = mix(transmitted, wireColor, mesh * wireAlpha);

  // Authentic Glass Garden GGX microfacet specular + Schlick Fresnel lighting
  vec3 V = normalize(vec3(uView * 0.45, 1.5));
  vec3 L = normalize(vec3(vec2(-0.46, 0.39) + uView * vec2(0.30, 0.16) - p, 0.85));
  vec3 H = normalize(L + V);
  float ndh = clamp(dot(N, H), 0.0, 1.0);
  float ndl = clamp(dot(N, L), 0.0, 1.0);
  float fresnel = 0.045 + 0.955 * pow(1.0 - clamp(dot(V, H), 0.0, 1.0), 5.0);

  float broad = distributionGGX(ndh, 0.43 + effRough * 0.12);
  float sharp = distributionGGX(ndh, 0.34 + effRough * 0.10);
  float specular = min((broad * 0.96 + sharp * 0.04) * fresnel * ndl * mix(1.15, 1.05, uDark), 1.0);

  vec3 specTint = mix(vec3(0.92, 0.95, 0.87), vec3(0.76, 0.88, 0.99), uDark);
  vec3 color = transmitted * (1.0 - fresnel) + specTint * specular;

  // Delicate wet-meniscus glint right along the boundary of a wiped clarity trail
  float wetRim = claritySmooth * (1.0 - claritySmooth) * 4.0;
  color += specTint * wetRim * mix(0.085, 0.10, uDark);

  // Natural Glass Garden recessed frame falloff
  float edge = 1.0 - smoothstep(0.32, 0.90, length((uv - 0.5) * vec2(1.0, 0.85)));
  color *= 0.86 + 0.14 * edge;

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh)
    gl.deleteShader(sh)
    throw new Error(`Shader compile error: ${log}`)
  }
  return sh
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc)
  const prog = gl.createProgram()!
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog)
    gl.deleteProgram(prog)
    throw new Error(`Program link error: ${log}`)
  }
  return prog
}

interface RenderTarget {
  fbo: WebGLFramebuffer
  tex: WebGLTexture
  w: number
  h: number
}

function createTarget(gl: WebGL2RenderingContext, w: number, h: number): RenderTarget {
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)

  const fbo = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { fbo, tex, w, h }
}

function resizeTarget(gl: WebGL2RenderingContext, rt: RenderTarget, w: number, h: number) {
  const nw = Math.max(2, Math.round(w))
  const nh = Math.max(2, Math.round(h))
  if (rt.w === nw && rt.h === nh) return
  rt.w = nw
  rt.h = nh
  gl.bindTexture(gl.TEXTURE_2D, rt.tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, nw, nh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
}

// High-resolution 1600x1400 mottled, veined botanical foliage layers matching Glass Garden's organic richness
function paintFoliageLayer(seed: number, nearFactor: number): HTMLCanvasElement {
  let state = seed >>> 0
  const rand = () => {
    state = (Math.imul(1664525, state) + 0x3c6ef35f) >>> 0
    return state / 4294967296
  }

  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 1400
  const ctx = canvas.getContext('2d')!

  const drawLeaf = (x: number, y: number, size: number, rot: number) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)

    const light = 25 + rand() * 17 + nearFactor * 5
    const widthScale = 0.8 + rand() * 0.28
    ctx.scale(widthScale, 1)

    const grad = ctx.createLinearGradient(-size * 0.5, 0, size * 0.6, size)
    grad.addColorStop(0, `hsl(${90 + rand() * 25} 32% ${light + 10}%)`)
    grad.addColorStop(0.38, `hsl(94 36% ${light}%)`)
    grad.addColorStop(0.68, `hsl(104 32% ${light - 7}%)`)
    grad.addColorStop(1, `hsl(116 28% ${light - 14}%)`)
    ctx.fillStyle = grad

    ctx.beginPath()
    ctx.moveTo(0, -size)
    ctx.bezierCurveTo(size * 0.18, -size * 0.65, size * 0.75, -size * 0.48, size * 0.6, size * 0.08)
    ctx.bezierCurveTo(size * 0.55, size * 0.48, size * 0.2, size * 0.65, 0, size * 0.45)
    ctx.bezierCurveTo(-size * 0.25, size * 0.7, -size * 0.65, size * 0.2, -size * 0.57, -size * 0.12)
    ctx.bezierCurveTo(-size * 0.5, -size * 0.6, -size * 0.14, -size * 0.58, 0, -size)
    ctx.fill()

    // Organic translucent cellular mottling inside each leaf
    ctx.save()
    ctx.clip()
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#e4edab0b' : '#10281009'
      ctx.beginPath()
      ctx.ellipse(
        (rand() - 0.5) * size * 1.4,
        (rand() * 1.5 - 1) * size,
        2 + rand() * size * 0.13,
        1 + rand() * size * 0.07,
        rand() * 3,
        0,
        Math.PI * 2,
      )
      ctx.fill()
    }
    ctx.restore()

    // Midrib and 6 pairs of curved lateral leaf veins
    ctx.strokeStyle = `hsla(74, 35%, ${light + 13}%, 0.25)`
    ctx.lineWidth = Math.max(0.6, size * 0.012)
    ctx.beginPath()
    ctx.moveTo(0, size * 0.5)
    ctx.lineTo(0, -size * 0.88)
    ctx.stroke()

    for (let v = 0; v < 6; v++) {
      const vy = -size * 0.62 + v * size * 0.17
      ctx.beginPath()
      ctx.moveTo(-size * 0.46, vy - size * 0.17)
      ctx.quadraticCurveTo(-size * 0.16, vy - size * 0.03, 0, vy)
      ctx.quadraticCurveTo(size * 0.2, vy - size * 0.06, size * 0.47, vy - size * 0.21)
      ctx.stroke()
    }

    ctx.restore()
  }

  const drawVine = (baseX: number, baseY: number, height: number, lean: number) => {
    const pts: Array<{ x: number; y: number }> = []
    const phase = rand() * 6
    for (let i = 0; i < 12; i++) {
      const f = i / 11
      pts.push({
        x: baseX + Math.sin(f * 5 + phase) * 75 + lean * f,
        y: baseY - f * height,
      })
    }

    ctx.strokeStyle = nearFactor === 0 ? '#263f2d' : '#65754a'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    pts.forEach((pt, idx) => (idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)))
    ctx.stroke()

    pts.forEach((pt, idx) => {
      if (idx < 2) return
      const side = idx % 2 ? 1 : -1
      const size = (48 + rand() * 38) * (nearFactor === 0 ? 0.7 : 1) * (1 - idx / 35)
      const lx = pt.x + side * (30 + rand() * 45)
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(pt.x, pt.y)
      ctx.lineTo(lx, pt.y - 9)
      ctx.stroke()
      drawLeaf(lx, pt.y - 14, size, side * (0.6 + rand() * 0.6))
    })
  }

  // Lush right-side conservatory canopy + gentle sunlit left framing stems (leaves open center clearing)
  for (let i = 0; i < 8; i++) {
    drawVine(730 + rand() * 840, 1460 + rand() * 170, 650 + rand() * 1050, (rand() - 0.65) * 380)
  }
  for (let i = 0; i < 3; i++) {
    drawVine(rand() * 630 - 100, 1480 + rand() * 200, 440 + rand() * 640, rand() * 220 - 110)
  }
  drawVine(90, 1100, 730, -100)

  return canvas
}

function uploadCanvasTexture(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  flipY: boolean,
): WebGLTexture {
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipY ? 1 : 0)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
  return tex
}

export function WiredGlassGarden({
  theme,
  docked,
  reducedMotion,
  inputRef,
}: WiredGlassGardenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const propsRef = useRef({ theme, docked, reducedMotion })

  useEffect(() => {
    propsRef.current = { theme, docked, reducedMotion }
  }, [theme, docked, reducedMotion])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
    if (!gl) return

    let normalProg: WebGLProgram
    let sceneProg: WebGLProgram
    let blurProg: WebGLProgram
    let glassProg: WebGLProgram
    try {
      normalProg = createProgram(gl, FULLSCREEN_VS, NORMAL_FS)
      sceneProg = createProgram(gl, FULLSCREEN_VS, SCENE_FS)
      blurProg = createProgram(gl, FULLSCREEN_VS, BLUR_FS)
      glassProg = createProgram(gl, FULLSCREEN_VS, GLASS_FS)
    } catch {
      return
    }

    const vao = gl.createVertexArray()!
    gl.bindVertexArray(vao)

    // Bake rich 1600x1400 botanical near/far textures once
    const farCanvas = paintFoliageLayer(78, 0)
    const nearCanvas = paintFoliageLayer(314, 1)
    const farTex = uploadCanvasTexture(gl, farCanvas, true)
    const nearTex = uploadCanvasTexture(gl, nearCanvas, true)

    // Interactive condensation-wipe & optical lens clarity 2D buffer (256x160)
    const clarityW = 256
    const clarityH = 160
    const clarityCanvas = document.createElement('canvas')
    clarityCanvas.width = clarityW
    clarityCanvas.height = clarityH
    const clarityCtx = clarityCanvas.getContext('2d')!
    clarityCtx.fillStyle = '#000'
    clarityCtx.fillRect(0, 0, clarityW, clarityH)
    const clarityTex = uploadCanvasTexture(gl, clarityCanvas, true)

    const normalRT = createTarget(gl, 640, 400)
    const sceneRT = createTarget(gl, 640, 400)
    const blurTiers = [
      { h: createTarget(gl, 320, 400), v: createTarget(gl, 320, 200) },
      { h: createTarget(gl, 160, 200), v: createTarget(gl, 160, 100) },
      { h: createTarget(gl, 80, 100), v: createTarget(gl, 80, 50) },
    ]

    const uNormalAspect = gl.getUniformLocation(normalProg, 'uAspect')

    const uSceneFar = gl.getUniformLocation(sceneProg, 'uFar')
    const uSceneNear = gl.getUniformLocation(sceneProg, 'uNear')
    const uSceneView = gl.getUniformLocation(sceneProg, 'uView')
    const uSceneAspect = gl.getUniformLocation(sceneProg, 'uAspect')
    const uSceneTime = gl.getUniformLocation(sceneProg, 'uTime')
    const uSceneDark = gl.getUniformLocation(sceneProg, 'uDark')

    const uBlurSrc = gl.getUniformLocation(blurProg, 'uSource')
    const uBlurStep = gl.getUniformLocation(blurProg, 'uStep')

    const uGlassBg = gl.getUniformLocation(glassProg, 'uBackground')
    const uGlassB1 = gl.getUniformLocation(glassProg, 'uBlur1')
    const uGlassB2 = gl.getUniformLocation(glassProg, 'uBlur2')
    const uGlassB3 = gl.getUniformLocation(glassProg, 'uBlur3')
    const uGlassNorm = gl.getUniformLocation(glassProg, 'uNormal')
    const uGlassClarity = gl.getUniformLocation(glassProg, 'uClarity')
    const uGlassRes = gl.getUniformLocation(glassProg, 'uResolution')
    const uGlassView = gl.getUniformLocation(glassProg, 'uView')
    const uGlassDark = gl.getUniformLocation(glassProg, 'uDark')
    const uGlassDocked = gl.getUniformLocation(glassProg, 'uDocked')

    let needsNormalBake = true
    let cssW = 1200
    let cssH = 680

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect()
      const w = Math.max(64, Math.round(rect.width))
      const h = Math.max(64, Math.round(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.25 : 1.5)
      const pw = Math.max(64, Math.round(w * dpr))
      const ph = Math.max(64, Math.round(h * dpr))
      if (canvas.width === pw && canvas.height === ph) return
      cssW = w
      cssH = h
      canvas.width = pw
      canvas.height = ph

      const normScale = Math.min(1, 1280 / Math.max(pw, ph))
      resizeTarget(gl, normalRT, pw * normScale, ph * normScale)
      resizeTarget(gl, sceneRT, pw * 0.7, ph * 0.7)

      let bw = sceneRT.w
      let bh = sceneRT.h
      for (const tier of blurTiers) {
        const nw = Math.max(4, Math.round(bw * 0.5))
        const nh = Math.max(4, Math.round(bh * 0.5))
        resizeTarget(gl, tier.h, nw, bh)
        resizeTarget(gl, tier.v, nw, nh)
        bw = nw
        bh = nh
      }
      needsNormalBake = true
    }

    const ro = new ResizeObserver(syncSize)
    ro.observe(canvas)
    syncSize()

    const paintRadialClarity = (
      nx: number,
      ny: number,
      rxPx: number,
      ryPx: number,
      alpha: number,
    ) => {
      const cx = nx * clarityW
      const cy = ny * clarityH
      const r = Math.max(8, Math.max(rxPx, ryPx))
      const grad = clarityCtx.createRadialGradient(cx, cy, r * 0.14, cx, cy, r)
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`)
      grad.addColorStop(0.62, `rgba(255, 255, 255, ${(alpha * 0.52).toFixed(3)})`)
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
      clarityCtx.save()
      clarityCtx.translate(cx, cy)
      clarityCtx.scale(rxPx / r, ryPx / r)
      clarityCtx.fillStyle = grad
      clarityCtx.beginPath()
      clarityCtx.arc(0, 0, r, 0, Math.PI * 2)
      clarityCtx.fill()
      clarityCtx.restore()
    }

    let rafId = 0
    let lastTime = performance.now()
    let elapsed = 0
    let viewX = 0
    let viewY = 0
    let darkBlend = propsRef.current.theme === 'dark' ? 1 : 0
    let dockedBlend = propsRef.current.docked ? 1 : 0

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render)
      const dt = Math.min(0.04, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      const { theme: curTheme, docked: isDocked, reducedMotion: reduced } = propsRef.current
      const inp = inputRef.current

      if (!reduced) {
        elapsed += dt * (isDocked ? 0.35 : 0.72)
      }

      const lerpAmt = reduced ? 1 : 1 - Math.exp(-8 * dt)
      darkBlend += ((curTheme === 'dark' ? 1 : 0) - darkBlend) * lerpAmt
      dockedBlend += ((isDocked ? 1 : 0) - dockedBlend) * lerpAmt

      // Authentic Glass Garden smooth floating light parallax + interactive mouse steer
      const ambientX = reduced || isDocked ? 0 : Math.sin(elapsed * 0.25) * 0.48
      const ambientY = reduced || isDocked ? 0 : Math.sin(elapsed * 0.18) * 0.22
      const targetViewX =
        inp.pointerInside && !isDocked ? (inp.pointerNx - 0.5) * 1.25 : ambientX
      const targetViewY =
        inp.pointerInside && !isDocked ? -(inp.pointerNy - 0.5) * 0.9 : ambientY
      const viewLerp = reduced ? 1 : 1 - Math.exp(-7.5 * dt)
      viewX += (targetViewX - viewX) * viewLerp
      viewY += (targetViewY - viewY) * viewLerp

      // Update condensation-wipe & dragged-toy clarity buffer (gently frosts back over ~6s)
      const decay = reduced ? 0.08 : Math.min(0.08, dt * 0.15)
      clarityCtx.globalCompositeOperation = 'source-over'
      clarityCtx.fillStyle = `rgba(0, 0, 0, ${decay.toFixed(4)})`
      clarityCtx.fillRect(0, 0, clarityW, clarityH)

      if (!isDocked && !reduced) {
        clarityCtx.globalCompositeOperation = 'lighter'

        // 1. Cursor condensation wipe trail
        if (inp.pointerInside && inp.pointerMoved) {
          const steps = 5
          for (let s = 1; s <= steps; s++) {
            const f = s / steps
            const ix = inp.prevPointerNx + (inp.pointerNx - inp.prevPointerNx) * f
            const iy = inp.prevPointerNy + (inp.pointerNy - inp.prevPointerNy) * f
            paintRadialClarity(ix, iy, 25, 25, 0.5)
          }
          inp.prevPointerNx = inp.pointerNx
          inp.prevPointerNy = inp.pointerNy
          inp.pointerMoved = false
        } else if (inp.pointerInside) {
          paintRadialClarity(inp.pointerNx, inp.pointerNy, 22, 22, 0.13)
        }

        // 2. Optical clarity lens underneath dragged Liquid Glass vessels + natural clarity under Jeweler's Loupe (idx 2)
        for (let i = 0; i < inp.toys.length; i++) {
          const toy = inp.toys[i]
          const isLoupe = i === 2
          if (!toy.dragging && !isLoupe) continue
          const scale = toy.dragging ? 1.45 : 0.92
          const rx = Math.max(12, toy.rx * clarityW * scale)
          const ry = Math.max(12, toy.ry * clarityH * scale)
          paintRadialClarity(toy.nx, toy.ny, rx, ry, toy.dragging ? 0.78 : 0.26)
        }
      }

      gl.activeTexture(gl.TEXTURE5)
      gl.bindTexture(gl.TEXTURE_2D, clarityTex)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, clarityCanvas)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)

      const aspect = cssW / Math.max(1, cssH)

      if (needsNormalBake) {
        needsNormalBake = false
        gl.bindFramebuffer(gl.FRAMEBUFFER, normalRT.fbo)
        gl.viewport(0, 0, normalRT.w, normalRT.h)
        gl.useProgram(normalProg)
        gl.uniform1f(uNormalAspect, aspect)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneRT.fbo)
      gl.viewport(0, 0, sceneRT.w, sceneRT.h)
      gl.useProgram(sceneProg)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, farTex)
      gl.uniform1i(uSceneFar, 0)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, nearTex)
      gl.uniform1i(uSceneNear, 1)
      gl.uniform2f(uSceneView, viewX, viewY)
      gl.uniform1f(uSceneAspect, aspect)
      gl.uniform1f(uSceneTime, elapsed)
      gl.uniform1f(uSceneDark, darkBlend)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.useProgram(blurProg)
      gl.uniform1i(uBlurSrc, 0)
      let srcTex = sceneRT.tex
      let srcW = sceneRT.w
      for (const tier of blurTiers) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, tier.h.fbo)
        gl.viewport(0, 0, tier.h.w, tier.h.h)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, srcTex)
        gl.uniform2f(uBlurStep, 1 / srcW, 0)
        gl.drawArrays(gl.TRIANGLES, 0, 3)

        gl.bindFramebuffer(gl.FRAMEBUFFER, tier.v.fbo)
        gl.viewport(0, 0, tier.v.w, tier.v.h)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, tier.h.tex)
        gl.uniform2f(uBlurStep, 0, 1 / tier.h.h)
        gl.drawArrays(gl.TRIANGLES, 0, 3)

        srcTex = tier.v.tex
        srcW = tier.v.w
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(glassProg)

      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, sceneRT.tex)
      gl.uniform1i(uGlassBg, 0)

      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, blurTiers[0].v.tex)
      gl.uniform1i(uGlassB1, 1)

      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, blurTiers[1].v.tex)
      gl.uniform1i(uGlassB2, 2)

      gl.activeTexture(gl.TEXTURE3)
      gl.bindTexture(gl.TEXTURE_2D, blurTiers[2].v.tex)
      gl.uniform1i(uGlassB3, 3)

      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, normalRT.tex)
      gl.uniform1i(uGlassNorm, 4)

      gl.activeTexture(gl.TEXTURE5)
      gl.bindTexture(gl.TEXTURE_2D, clarityTex)
      gl.uniform1i(uGlassClarity, 5)

      gl.uniform2f(uGlassRes, canvas.width, canvas.height)
      gl.uniform2f(uGlassView, viewX, viewY)
      gl.uniform1f(uGlassDark, darkBlend)
      gl.uniform1f(uGlassDocked, dockedBlend)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    rafId = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(rafId)
      ro.disconnect()
      gl.deleteProgram(normalProg)
      gl.deleteProgram(sceneProg)
      gl.deleteProgram(blurProg)
      gl.deleteProgram(glassProg)
      gl.deleteVertexArray(vao)
      gl.deleteTexture(farTex)
      gl.deleteTexture(nearTex)
      gl.deleteTexture(clarityTex)
      for (const rt of [normalRT, sceneRT, ...blurTiers.flatMap((t) => [t.h, t.v])]) {
        gl.deleteFramebuffer(rt.fbo)
        gl.deleteTexture(rt.tex)
      }
    }
  }, [inputRef])

  return <canvas ref={canvasRef} className="wired-glass-canvas" aria-hidden="true" />
}
