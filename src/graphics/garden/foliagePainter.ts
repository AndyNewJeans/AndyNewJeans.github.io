export const FOLIAGE_WIDTH = 1600
export const FOLIAGE_HEIGHT = 1400
export const FAR_FOLIAGE_SEED = 78
export const NEAR_FOLIAGE_SEED = 314

/**
 * Deterministic LCG PRNG preserving the exact Glass Garden botanical layout.
 * Constants: multiplier 1664525, increment 0x3c6ef35f, uint32 state.
 */
export function createFoliagePrng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 0x3c6ef35f) >>> 0
    return state / 4294967296
  }
}

export type FoliageDrawContext =
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D

/**
 * High-resolution 1600x1400 mottled, veined botanical foliage rasterizer.
 * When flipY is true, pre-flips vertically in Canvas2D space so ImageBitmap
 * textures upload directly into WebGL2 with UNPACK_FLIP_Y_WEBGL = 0.
 */
export function paintFoliageToContext(
  ctx: FoliageDrawContext,
  seed: number,
  nearFactor: number,
  flipY = false,
): void {
  const rand = createFoliagePrng(seed)

  ctx.save()
  if (flipY) {
    ctx.translate(0, FOLIAGE_HEIGHT)
    ctx.scale(1, -1)
  }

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
    ctx.bezierCurveTo(
      size * 0.18,
      -size * 0.65,
      size * 0.75,
      -size * 0.48,
      size * 0.6,
      size * 0.08,
    )
    ctx.bezierCurveTo(size * 0.55, size * 0.48, size * 0.2, size * 0.65, 0, size * 0.45)
    ctx.bezierCurveTo(
      -size * 0.25,
      size * 0.7,
      -size * 0.65,
      size * 0.2,
      -size * 0.57,
      -size * 0.12,
    )
    ctx.bezierCurveTo(-size * 0.5, -size * 0.6, -size * 0.14, -size * 0.58, 0, -size)
    ctx.fill()

    // Organic translucent cellular mottling inside each leaf (65 speckles)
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

  // Lush right-side conservatory canopy (8) + gentle sunlit left framing stems (3) + framing stem at x=90
  for (let i = 0; i < 8; i++) {
    drawVine(
      730 + rand() * 840,
      1460 + rand() * 170,
      650 + rand() * 1050,
      (rand() - 0.65) * 380,
    )
  }
  for (let i = 0; i < 3; i++) {
    drawVine(
      rand() * 630 - 100,
      1480 + rand() * 200,
      440 + rand() * 640,
      rand() * 220 - 110,
    )
  }
  drawVine(90, 1100, 730, -100)

  ctx.restore()
}
