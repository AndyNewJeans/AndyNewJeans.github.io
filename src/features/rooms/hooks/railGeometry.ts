import type { CaseSectionId, CaseSectionSpec } from '@/domain'

export interface RailGeometry {
  readonly startY: number
  readonly endY: number
  readonly height: number
  readonly centers: readonly number[]
}

export interface StopsCache {
  readonly maxScroll: number
  readonly stops: readonly number[]
}

function measureButtonCenter(
  btn: HTMLButtonElement | null | undefined,
  rail: HTMLElement | null,
  railRect: DOMRect | undefined,
): number | null {
  if (!btn) return null
  if (btn.offsetHeight > 0) {
    if (!railRect || (rail && btn.offsetParent === rail)) {
      return btn.offsetTop + btn.offsetHeight / 2
    }
    const btnRect = btn.getBoundingClientRect()
    return btnRect.top - railRect.top + btnRect.height / 2
  }
  if (!railRect) return null
  const btnRect = btn.getBoundingClientRect()
  return btnRect.height > 0 ? btnRect.top - railRect.top + btnRect.height / 2 : null
}

export function measureRailGeometry(
  rail: HTMLElement | null,
  sections: readonly CaseSectionSpec[],
  buttonMap: ReadonlyMap<CaseSectionId, HTMLButtonElement | null>,
): RailGeometry {
  if (sections.length === 0) {
    return { startY: 0, endY: 0, height: 1, centers: [] }
  }

  const railRect = rail?.getBoundingClientRect()
  const centers: number[] = []
  let hasMeasuredLayout = false

  for (const section of sections) {
    const measured = measureButtonCenter(buttonMap.get(section.id), rail, railRect)
    if (measured !== null) {
      hasMeasuredLayout = true
      centers.push(measured)
    } else {
      centers.push(0)
    }
  }

  if (!hasMeasuredLayout) {
    return { startY: 0, endY: 0, height: 1, centers: sections.map(() => 0) }
  }

  const startY = centers[0] ?? 0
  const endY = centers[centers.length - 1] ?? startY
  const measuredHeight =
    rail && rail.offsetHeight > 0 ? rail.offsetHeight : Math.max(endY + startY, 1)

  return { startY, endY, height: Math.max(1, measuredHeight), centers }
}

export function sameGeometry(a: RailGeometry, b: RailGeometry): boolean {
  if (
    Math.abs(a.startY - b.startY) > 0.25 ||
    Math.abs(a.endY - b.endY) > 0.25 ||
    Math.abs(a.height - b.height) > 0.25 ||
    a.centers.length !== b.centers.length
  ) {
    return false
  }
  return a.centers.every((val, i) => Math.abs(val - (b.centers[i] ?? 0)) <= 0.25)
}

export function interpolateCenter(centers: readonly number[], progress: number): number {
  const first = centers[0]
  if (first === undefined) return 0
  if (centers.length === 1) return first
  const clamped = Math.max(0, Math.min(centers.length - 1, progress))
  const lo = Math.floor(clamped)
  const hi = Math.min(centers.length - 1, lo + 1)
  const loVal = centers[lo] ?? first
  const hiVal = centers[hi] ?? loVal
  return loVal + (hiVal - loVal) * (clamped - lo)
}

function computeSectionStops(
  scroller: HTMLElement,
  sections: readonly CaseSectionSpec[],
  maxScroll: number,
): number[] {
  const scrollerRect = scroller.getBoundingClientRect()
  const scrollTop = scroller.scrollTop
  const anchorOffset = Math.min(240, scroller.clientHeight * 0.34)
  const denom = Math.max(1, sections.length - 1)

  const stops = sections.map((sec, idx) => {
    if (idx === 0) return 0
    const el = scroller.querySelector<HTMLElement>(`[data-sec="${sec.id}"]`)
    if (!el) return (idx / denom) * maxScroll
    const rawTop =
      el.getBoundingClientRect().top - scrollerRect.top + scrollTop - anchorOffset
    return Math.max(0, Math.min(maxScroll, rawTop))
  })

  for (let i = 1; i < stops.length; i++) {
    const prev = stops[i - 1] ?? 0
    const cur = stops[i] ?? prev
    if (cur <= prev + 8) {
      stops[i] = Math.min(maxScroll, prev + Math.max(16, maxScroll * 0.35))
    }
  }
  return stops
}

export function measureSectionStops(
  scroller: HTMLElement,
  sections: readonly CaseSectionSpec[],
): StopsCache {
  const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight)
  const stops = computeSectionStops(scroller, sections, maxScroll)
  return { maxScroll, stops }
}

export function sameStopsCache(a: StopsCache, b: StopsCache): boolean {
  if (
    Math.abs(a.maxScroll - b.maxScroll) > 0.5 ||
    a.stops.length !== b.stops.length
  ) {
    return false
  }
  return a.stops.every((val, i) => Math.abs(val - (b.stops[i] ?? 0)) <= 0.5)
}

export function computeScrollProgress(
  scrollTop: number,
  maxScroll: number,
  stops: readonly number[],
): number {
  if (stops.length <= 1) return 0
  if (scrollTop >= maxScroll - 14) return stops.length - 1

  let progress = 0
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i] ?? 0
    const b = stops[i + 1] ?? a
    if (scrollTop >= a && scrollTop <= b) {
      return i + (scrollTop - a) / Math.max(1, b - a)
    }
    if (scrollTop > b) {
      progress = i + 1
    }
  }
  return progress
}
