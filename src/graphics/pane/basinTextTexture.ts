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
    // Split cleanly by clauses/punctuation first; if only 1-2 long chunks exist, split on spaces/boundaries
    const clauses = trimmed.match(/[^，、；：。]+[，、；：。]?/g) ?? [trimmed]
    if (clauses.length >= 2) return clauses.map((c) => c.trim()).filter(Boolean)
    return trimmed.split(/\s+/).filter(Boolean)
  }
  return trimmed.split(/\s+/).filter(Boolean)
}

/**
 * Balances subtitle lines by minimizing the widest wrapped line:
 * splits subtitle into `targetLines` (2 wide, 3 compact) with balanced line widths.
 */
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

  const measureGroup = (group: readonly string[]) =>
    ctx.measureText(group.join(sep)).width

  let bestLines: string[] = [pieces.join(sep)]
  let bestMaxW = Infinity

  const search = (start: number, remaining: number, acc: string[][]) => {
    if (remaining === 1) {
      const groups = [...acc, pieces.slice(start)]
      let maxW = 0
      for (const g of groups) {
        const w = measureGroup(g)
        if (w > maxW) maxW = w
      }
      if (maxW < bestMaxW) {
        bestMaxW = maxW
        bestLines = groups.map((g) => g.join(sep))
      }
      return
    }
    const maxEnd = pieces.length - remaining + 1
    for (let end = start + 1; end <= maxEnd; end++) {
      search(end, remaining - 1, [...acc, pieces.slice(start, end)])
    }
  }

  search(0, count, [])
  return { lines: bestLines, maxWidth: bestMaxW }
}

// Measure the text with the same font and tracking used by the HTML fallback.
function computeBasinTextLayout(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  spec: BasinHeadlineSpec,
  compact: boolean,
): {
  readonly lines: readonly TextLineLayout[]
  readonly blockWidth: number
  readonly blockHeight: number
  readonly centerYOffset: number
} {
  const landscape = cssH < 440 && cssW >= 440
  const compactLayout = compact && !landscape
  const isCjk = spec.lang === 'zh' || CJK_RE.test(spec.subtitle) || CJK_RE.test(spec.title)
  const tokens = getComputedStyle(document.documentElement)
  const family = tokens.getPropertyValue('--font-sans').trim()
  const weight = tokens.getPropertyValue('--type-stage-title-weight').trim()
  const tracking = tokens.getPropertyValue('--type-stage-title-tracking').trim()
  const maxBoxW = compactLayout ? cssW * 0.78 : Math.min(540, cssW * 0.44)

  // Measure in normalized unit space (S2 = 100px reference) then scale cleanly to basin clearing
  const refS2 = 100
  ctx.font = `500 ${refS2}px ${family}`
  ctx.letterSpacing = '0px'
  const cjkSubtitle = CJK_RE.test(spec.subtitle)
  let balanced = balanceLines(ctx, spec.subtitle, 2, cjkSubtitle)
  // Give longer previews an extra line before shrinking the text on phones.
  if (compactLayout && !cjkSubtitle && balanced.maxWidth * 16 > maxBoxW * refS2) {
    balanced = balanceLines(ctx, spec.subtitle, 3, false)
  }

  ctx.font = `${weight} ${refS2}px ${family}`
  ctx.letterSpacing = tracking
  const titleWidthAt100 = spec.title ? ctx.measureText(spec.title).width : 0
  const titleEm = Math.max(0.5, titleWidthAt100 / refS2)

  const titleRatio = isCjk ? 2.15 : 2.45
  const refS1 = balanced.maxWidth
    ? Math.max(refS2 * 1.8, Math.min(refS2 * titleRatio, (1.08 * balanced.maxWidth) / titleEm))
    : refS2 * titleRatio

  const refBlockW = Math.max(titleEm * refS1, balanced.maxWidth)
  const subLead = isCjk ? 1.5 : 1.4
  const base0 = refS1 * 0.95
  const subBases: number[] = []
  for (let i = 0; i < balanced.lines.length; i++) {
    const prev = i === 0 ? base0 + refS1 * 0.3 + refS2 * 1.05 : (subBases[i - 1] ?? base0) + refS2 * subLead
    subBases.push(prev)
  }
  const lastBase = subBases[subBases.length - 1] ?? base0
  const refBlockH = lastBase + refS2 * 0.28

  const maxBoxH = compactLayout ? cssH * 0.26 : Math.min(220, cssH * 0.34)
  const maxS2 = compactLayout ? 18 : 23
  const scale = Math.min(
    maxBoxW / Math.max(1, refBlockW),
    maxBoxH / Math.max(1, refBlockH),
    maxS2 / refS2,
  )

  const s1 = refS1 * scale
  const s2 = refS2 * scale
  const titleFont = `${weight} ${s1.toFixed(2)}px ${family}`
  const subFont = `500 ${s2.toFixed(2)}px ${family}`

  const lines: TextLineLayout[] = []
  if (spec.title) {
    lines.push({
      text: spec.title,
      font: titleFont,
      tracking,
      isTitle: true,
      base: base0 * scale,
    })
  }
  for (let i = 0; i < balanced.lines.length; i++) {
    const text = balanced.lines[i]
    const b = subBases[i]
    if (!text || b === undefined) continue
    lines.push({
      text,
      font: subFont,
      tracking: '0px',
      isTitle: false,
      base: b * scale,
    })
  }

  return {
    lines,
    blockWidth: refBlockW * scale,
    blockHeight: refBlockH * scale,
    // Centered on desktop; lifted slightly on compact mobile above the lower items
    centerYOffset: compactLayout ? -Math.min(62, cssH * 0.075) : landscape ? -16 : -6,
  }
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
