import type { Lang } from '@/domain'

export interface BasinHeadlineSpec {
  readonly title: string
  readonly subtitle: string
  readonly lang: Lang
}

interface TextLineLayout {
  readonly text: string
  readonly font: string
  readonly size: number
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
 * Recursive min-max width line partitioner (matches kiabai.me drawFloorText):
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

function buildFonts(lang: Lang): {
  readonly titleFamily: string
  readonly titleWeight: number
  readonly subFamily: string
  readonly subWeight: number
} {
  const isZh = lang === 'zh'
  return {
    titleFamily: isZh
      ? '"Instrument Serif", "Noto Serif SC", "Songti SC", Georgia, serif'
      : '"Instrument Serif", Georgia, serif',
    titleWeight: isZh ? 500 : 400,
    subFamily:
      '"Plus Jakarta Sans", "PingFang SC", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif',
    subWeight: 500,
  }
}

/**
 * Computes kiabai.me-proportioned basin text layout:
 * - Balanced 2-line desktop / 3-line mobile subtitle
 * - Title S1 = min(S2 * 2.1, 1.1 * bodyW / titleEm) so title & body lock into one sculptural block
 * - Exact kiabai.me vertical rhythm: base0 = 0.95*S1, gap = 0.32*S1 + 1.05*S2, leading = 1.3x EN / 1.5x CJK
 * - Scaled proportionally to fit cleanly inside the basin clearing between floating miniatures
 */
function computeBasinTextLayout(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  spec: BasinHeadlineSpec,
): {
  readonly lines: readonly TextLineLayout[]
  readonly blockHeight: number
  readonly centerYOffset: number
} {
  const compact = cssW < 860
  const isCjk = spec.lang === 'zh' || CJK_RE.test(spec.subtitle) || CJK_RE.test(spec.title)
  const fonts = buildFonts(spec.lang)

  // Measure in normalized unit space (S2 = 100px reference) then scale cleanly to basin clearing
  const refS2 = 100
  ctx.font = `${fonts.subWeight} ${refS2}px ${fonts.subFamily}`
  const targetSubLines = compact ? (isCjk ? 2 : 3) : 2
  const balanced = balanceLines(ctx, spec.subtitle, targetSubLines, isCjk)

  ctx.font = `${fonts.titleWeight} ${refS2}px ${fonts.titleFamily}`
  const titleWidthAt100 = spec.title ? ctx.measureText(spec.title).width : 0
  const titleEm = Math.max(0.5, titleWidthAt100 / refS2)

  // Exact kiabai.me ratio: S1 = min(S2 * 2.1, 1.1 * bodyW / titleEm), with a calm floor when body is short
  const refS1 =
    balanced.maxWidth > 0
      ? Math.max(refS2 * 1.65, Math.min(refS2 * 2.1, (1.1 * balanced.maxWidth) / titleEm))
      : refS2 * 2.1

  const refBlockW = Math.max(titleEm * refS1, balanced.maxWidth)
  const subLead = isCjk ? 1.5 : 1.3
  const base0 = refS1 * 0.95
  const subBases: number[] = []
  for (let i = 0; i < balanced.lines.length; i++) {
    const prev = i === 0 ? base0 + refS1 * 0.32 + refS2 * 1.05 : (subBases[i - 1] ?? base0) + refS2 * subLead
    subBases.push(prev)
  }
  const lastBase = subBases[subBases.length - 1] ?? base0
  const refBlockH = lastBase + refS2 * 0.28

  // Target clearing footprint inside the basin between the 5 miniatures (kiabai.me proportions)
  const maxBoxW = compact ? cssW * 0.78 : Math.min(540, cssW * 0.44)
  const maxBoxH = compact ? cssH * 0.26 : Math.min(220, cssH * 0.34)
  const maxS2 = compact ? (isCjk ? 19 : 20) : isCjk ? 26 : 30
  const scale = Math.min(
    maxBoxW / Math.max(1, refBlockW),
    maxBoxH / Math.max(1, refBlockH),
    maxS2 / refS2,
  )

  const s1 = refS1 * scale
  const s2 = refS2 * scale
  const titleFont = `${fonts.titleWeight} ${s1.toFixed(2)}px ${fonts.titleFamily}`
  const subFont = `${fonts.subWeight} ${s2.toFixed(2)}px ${fonts.subFamily}`

  const lines: TextLineLayout[] = []
  if (spec.title) {
    lines.push({
      text: spec.title,
      font: titleFont,
      size: s1,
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
      size: s2,
      isTitle: false,
      base: b * scale,
    })
  }

  return {
    lines,
    blockHeight: refBlockH * scale,
    // Dead-center on desktop like kiabai.me; gentle upward breath on compact mobile above lower 3 toys
    centerYOffset: compact ? -62 : -6,
  }
}

/**
 * Rasterizes the basin center headline + subtitle into a crisp high-DPI alpha mask
 * (R = 255 for headline, R = 212 for subtitle, A = coverage) for WebGL2 glass refraction.
 */
export function paintBasinHeadlineCanvas(
  canvas: HTMLCanvasElement,
  pixelW: number,
  pixelH: number,
  cssW: number,
  cssH: number,
  spec: BasinHeadlineSpec,
): void {
  if (canvas.width !== pixelW) canvas.width = pixelW
  if (canvas.height !== pixelH) canvas.height = pixelH

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, pixelW, pixelH)
  if (!spec.title && !spec.subtitle) return

  const scaleX = pixelW / Math.max(1, cssW)
  const scaleY = pixelH / Math.max(1, cssH)
  ctx.save()
  ctx.scale(scaleX, scaleY)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  const layout = computeBasinTextLayout(ctx, cssW, cssH, spec)
  const topY = cssH * 0.5 + layout.centerYOffset - layout.blockHeight * 0.5
  const centerX = cssW * 0.5

  for (const line of layout.lines) {
    ctx.font = line.font
    ctx.fillStyle = line.isTitle ? 'rgb(255, 255, 255)' : 'rgb(218, 255, 218)'
    ctx.fillText(line.text, centerX, topY + line.base)
  }

  ctx.restore()
}
