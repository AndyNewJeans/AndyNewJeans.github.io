import type { Lang } from '@/domain'

export interface BasinHeadlineSpec {
  readonly title: string
  readonly subtitle: string
  readonly lang: Lang
}

interface TextLineLayout {
  readonly text: string
  readonly font: string
  readonly tracking: string
  readonly isTitle: boolean
  readonly base: number
}

const CJK_RE = /[\u3400-\u9fff]/

function splitPieces(text: string, isCjk: boolean): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  if (isCjk) {
    // Prefer complete phrases when punctuation provides a natural break.
    const clauses = trimmed.match(/[^，、；：。]+[，、；：。]?/g) ?? [trimmed]
    if (clauses.length >= 2) return clauses.map((c) => c.trim()).filter(Boolean)
  }
  return trimmed.split(/\s+/).filter(Boolean)
}

// Minimize the widest line while preserving word or phrase order.
function balanceLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  targetLines: number,
  isCjk: boolean,
): { readonly lines: string[]; readonly maxWidth: number } {
  const pieces = splitPieces(text, isCjk)
  if (pieces.length === 0) return { lines: [], maxWidth: 0 }

  const sep = isCjk ? '' : ' '
  const count = Math.min(targetLines, pieces.length)
  if (count <= 1) {
    const joined = pieces.join(sep)
    return { lines: [joined], maxWidth: ctx.measureText(joined).width }
  }

  let bestLines: string[] = []
  let bestMaxW = Infinity

  // The same word range recurs in several possible three-line wraps.
  const widths = new Map<string, number>()
  function measure(line: string) {
    const width = widths.get(line) ?? ctx.measureText(line).width
    widths.set(line, width)
    return width
  }

  function search(start: number, remaining: number, lines: string[], widest = 0) {
    if (remaining === 1) {
      const last = pieces.slice(start).join(sep)
      const maxWidth = Math.max(widest, measure(last))
      if (maxWidth < bestMaxW) {
        bestMaxW = maxWidth
        bestLines = [...lines, last]
      }
      return
    }
    const maxEnd = pieces.length - remaining + 1
    for (let end = start + 1; end <= maxEnd; end++) {
      const line = pieces.slice(start, end).join(sep)
      const width = Math.max(widest, measure(line))
      if (width < bestMaxW) search(end, remaining - 1, [...lines, line], width)
    }
  }

  search(0, count, [])
  return { lines: bestLines, maxWidth: bestMaxW }
}

const REFERENCE_SIZE = 100

function headlineBox(width: number, height: number, compact: boolean) {
  const landscape = height < 440 && width >= 440
  if (compact && !landscape) {
    return {
      maxWidth: width * 0.78, maxHeight: height * 0.26, maxSubtitle: 18,
      offset: -Math.min(62, height * 0.075), allowThirdLine: true,
    }
  }
  return {
    maxWidth: Math.min(540, width * 0.44), maxHeight: Math.min(220, height * 0.34),
    maxSubtitle: 23, offset: landscape ? -16 : -6, allowThirdLine: false,
  }
}

// Measure at one reference size using the same font and tracking as the HTML fallback.
function measureHeadline(ctx: CanvasRenderingContext2D, spec: BasinHeadlineSpec, box: ReturnType<typeof headlineBox>) {
  const tokens = getComputedStyle(document.documentElement)
  const family = tokens.getPropertyValue('--font-sans').trim()
  const weight = tokens.getPropertyValue('--type-stage-title-weight').trim()
  const tracking = tokens.getPropertyValue('--type-stage-title-tracking').trim()

  ctx.font = `500 ${REFERENCE_SIZE}px ${family}`
  ctx.letterSpacing = '0px'
  const cjkSubtitle = CJK_RE.test(spec.subtitle)
  let subtitle = balanceLines(ctx, spec.subtitle, 2, cjkSubtitle)
  if (box.allowThirdLine && !cjkSubtitle && subtitle.maxWidth * 16 > box.maxWidth * REFERENCE_SIZE) {
    subtitle = balanceLines(ctx, spec.subtitle, 3, false)
  }

  ctx.font = `${weight} ${REFERENCE_SIZE}px ${family}`
  ctx.letterSpacing = tracking
  const width = spec.title ? ctx.measureText(spec.title).width : 0
  const titleEm = Math.max(0.5, width / REFERENCE_SIZE)
  const cjk = spec.lang === 'zh' || cjkSubtitle || CJK_RE.test(spec.title)
  return { family, weight, tracking, titleEm, subtitle, cjk }
}

function computeBasinTextLayout(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  spec: BasinHeadlineSpec,
  compact: boolean,
) {
  const box = headlineBox(cssW, cssH, compact)
  const { family, weight, tracking, titleEm, subtitle, cjk } = measureHeadline(ctx, spec, box)
  const maxTitle = REFERENCE_SIZE * (cjk ? 2.15 : 2.45)
  const titleSize = subtitle.maxWidth
    ? Math.max(REFERENCE_SIZE * 1.8, Math.min(maxTitle, (1.08 * subtitle.maxWidth) / titleEm))
    : maxTitle
  const width = Math.max(titleEm * titleSize, subtitle.maxWidth)
  const titleBase = titleSize * 0.95
  const firstBase = titleBase + titleSize * 0.3 + REFERENCE_SIZE * 1.05
  const leading = REFERENCE_SIZE * (cjk ? 1.5 : 1.4)
  const bases = subtitle.lines.map((_, i) => firstBase + i * leading)
  const height = (bases.at(-1) ?? titleBase) + REFERENCE_SIZE * 0.28
  const scale = Math.min(box.maxWidth / width, box.maxHeight / height, box.maxSubtitle / REFERENCE_SIZE)

  const subFont = `500 ${(REFERENCE_SIZE * scale).toFixed(2)}px ${family}`
  const lines: TextLineLayout[] = subtitle.lines.map((text, i) => ({
    text, font: subFont, tracking: '0px', isTitle: false, base: bases[i]! * scale,
  }))
  if (spec.title) {
    lines.unshift({
      text: spec.title,
      font: `${weight} ${(titleSize * scale).toFixed(2)}px ${family}`,
      tracking, isTitle: true, base: titleBase * scale,
    })
  }

  return { lines, blockWidth: width * scale, blockHeight: height * scale, centerYOffset: box.offset }
}

/**
 * Rasterizes the basin center headline + subtitle into a crisp high-DPI alpha mask
 * (R = 255 for headline, R = 218 for subtitle, A = coverage) for WebGL2 glass refraction.
 * Line breaks are normalized to the full pane so the entry timing stays the same.
 */
export function paintBasinHeadlineCanvas(
  canvas: HTMLCanvasElement,
  pixelW: number,
  pixelH: number,
  cssW: number,
  cssH: number,
  spec: BasinHeadlineSpec,
  compact = false,
) {
  const breaks: [number, number, number] = [-1, -1, -1]
  const ctx = canvas.getContext('2d')
  if (!ctx) return breaks
  if (!spec.title && !spec.subtitle) {
    canvas.width = canvas.height = 1
    return breaks
  }

  const scaleX = pixelW / Math.max(1, cssW)
  const scaleY = pixelH / Math.max(1, cssH)
  const layout = computeBasinTextLayout(ctx, cssW, cssH, spec, compact)

  // Crop identical whole-pixel margins on opposite sides. This keeps the
  // original sampling grid even for odd pane sizes and fractional DPRs.
  // Leave space for glyph overhang, refraction, shadow and four filter pixels.
  const margin = 12 + cssH * 0.008 + 4 / Math.min(scaleX, scaleY)
  const insetX = Math.max(0, Math.floor((cssW / 2 - layout.blockWidth / 2 - margin) * scaleX))
  const insetY = Math.max(0, Math.floor(
    (cssH / 2 - layout.blockHeight / 2 - Math.abs(layout.centerYOffset) - margin) * scaleY,
  ))
  const width = pixelW - 2 * insetX
  const height = pixelH - 2 * insetY
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.setTransform(scaleX, 0, 0, scaleY, -insetX, -insetY)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const topY = cssH * 0.5 + layout.centerYOffset - layout.blockHeight * 0.5
  const centerX = cssW * 0.5

  for (const [i, line] of layout.lines.entries()) {
    const next = layout.lines[i + 1]
    if (next) {
      // Put the split in the whitespace below each baseline, allowing
      // extra room for the larger descenders in the title.
      const gap = (next.base - line.base) * (line.isTitle ? 0.42 : 0.27)
      breaks[i] = 1 - (topY + line.base + gap) / cssH
    }
    ctx.font = line.font
    ctx.letterSpacing = line.tracking
    ctx.fillStyle = line.isTitle ? 'rgb(255, 255, 255)' : 'rgb(218, 255, 218)'
    ctx.fillText(line.text, centerX, topY + line.base)
  }

  ctx.restore()
  return breaks
}
