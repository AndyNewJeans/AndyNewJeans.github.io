import { ROOM_IDS, ROOM_REGISTRY, type RoomId, type RoomSide } from '@/domain'
import type { CharmHome, LayoutMetrics } from './types'

export interface WorldRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface PeekAnchorInput {
  readonly x: number
  readonly y: number
  readonly basinLeft: number
  readonly basinRight: number
  readonly basinTop: number
  readonly basinBottom: number
  readonly activeSide: RoomSide
  readonly viewportW: number
  readonly viewportH: number
}

export interface PeekPosition {
  readonly width: number
  readonly left: number
  readonly top: number
  readonly side: RoomSide
}

// The center of each suction cup sits one radius below the top of the control.
export const CUP_RADIUS = 0.14
export const BASIN_RADIUS_PX = 26
export const COMPACT_BREAKPOINT_PX = 860
export const COMPACT_MEDIA_QUERY = `(max-width: ${COMPACT_BREAKPOINT_PX - 1}px)`

export function isCompactViewport(width: number): boolean {
  return width < COMPACT_BREAKPOINT_PX
}

// The layout owns the hit target and its travel limits. Only the artwork
// differs between square project icons and the two cut-out charms.
function charmSize(id: RoomId, m: LayoutMetrics): number {
  const project = ROOM_REGISTRY[id].kind === 'project'
  const wide = project ? 175 : 184
  if (m.basinH < 460 && m.basinW >= 460) {
    return Math.round(Math.max(52, wide * m.basinH / 715))
  }
  const size = m.compact ? (project ? 110 : 112) : wide
  const scale = m.compact
    ? Math.min(1, m.basinH / 675, m.basinW / 350)
    : Math.min(1, m.basinH / 700, m.basinW / 1020)
  return Math.round(size * scale)
}

function getEffectiveRoomSide(room: RoomId, compact: boolean): RoomSide {
  return compact ? 'top' : ROOM_REGISTRY[room].side
}

export function computeMetrics(w: number, h: number): LayoutMetrics {
  const compact = isCompactViewport(w)
  const topChrome = compact ? 58 : 64
  const rimGap = compact ? 14 : 24

  if (compact) {
    const basinW = Math.max(300, w - 24)
    const basinH = Math.max(240, h - topChrome - 20)
    return {
      w,
      h,
      compact: true,
      basinW,
      basinH,
      basinRadius: BASIN_RADIUS_PX,
      basinYOffset: 16,
      dockH: 82,
      dockV: 0,
      topChrome,
      rimGap,
      dockSize: 44,
    }
  }

  const basinW = Math.min(1248, Math.max(740, w - 32))
  const basinH = Math.min(700, Math.max(240, h - topChrome - 42))
  const dockH = w < 1040 ? 142 : 112
  const dockV = Math.min(138, Math.max(114, Math.round(w * 0.104)))

  return {
    w,
    h,
    compact: false,
    basinW,
    basinH,
    basinRadius: BASIN_RADIUS_PX,
    basinYOffset: 18,
    dockH,
    dockV,
    topChrome,
    rimGap,
    dockSize: 64,
  }
}

export function getCameraTarget(room: RoomId | null, m: LayoutMetrics): [number, number] {
  if (!room) {
    return [m.w * 0.5, m.h * 0.5]
  }
  const side = getEffectiveRoomSide(room, m.compact)
  switch (side) {
    case 'top':
      return [m.w * 0.5, m.h - m.dockH + m.basinH * 0.5 - m.basinYOffset]
    case 'bottom':
      return [m.w * 0.5, m.dockH - m.basinH * 0.5 - m.basinYOffset]
    case 'left':
      return [m.w - m.dockV + m.basinW * 0.5, m.h * 0.5]
    case 'right':
      return [m.dockV - m.basinW * 0.5, m.h * 0.5]
  }
}

// The caption disappears whenever the hanging face crosses the greeting.
export function coversHeadline(x: number, y: number, m: LayoutMetrics): boolean {
  const centerY = m.basinH / 2 - (m.compact ? Math.min(62, m.basinH * 0.075) : 6)
  return Math.abs(x - m.basinW / 2) < Math.min(320, m.basinW * 0.36) &&
    Math.abs(y - centerY) < Math.min(m.basinH * 0.17, 112)
}

export function getCharmHome(id: RoomId, m: LayoutMetrics): CharmHome {
  const { anchors } = ROOM_REGISTRY[id]
  const portrait = m.compact && (m.basinH >= 460 || m.basinW < 460)
  const [nx, ny] = portrait ? anchors.portrait : anchors.wide
  const size = charmSize(id, m)
  const inset = (m.compact ? 14 : 22) + size / 2
  const bounds = {
    left: inset,
    right: m.basinW - inset,
    top: inset,
    bottom: m.basinH - inset - 18, // caption below the face
  }
  return {
    x: Math.max(bounds.left, Math.min(bounds.right, nx * m.basinW)),
    y: Math.max(bounds.top, Math.min(bounds.bottom, ny * m.basinH)),
    size,
    bounds,
  }
}

export function getDockedPoint(
  orderIndex: number,
  activeRoom: RoomId,
  m: LayoutMetrics,
): [number, number] {
  const side = getEffectiveRoomSide(activeRoom, m.compact)
  const count = ROOM_IDS.length
  const offset = orderIndex - (count - 1) * 0.5

  if (side === 'top') {
    const step = m.compact
      ? Math.min(54, (m.basinW - 36) / count)
      : Math.min(84, (m.basinW - 120) / count)
    return [m.basinW * 0.5 + offset * step, m.dockH * 0.5]
  }

  if (side === 'bottom') {
    const step = Math.min(82, (m.basinW - 120) / count)
    const stripCenterY = m.w < 1040 ? m.basinH - 46 : m.basinH - m.dockH * 0.5
    return [m.basinW * 0.5 + offset * step, stripCenterY]
  }

  const vStep = Math.min(82, (m.basinH - 52) / count)
  if (side === 'left') {
    return [m.dockV * 0.5, m.basinH * 0.5 + offset * vStep]
  }
  return [m.basinW - m.dockV * 0.5, m.basinH * 0.5 + offset * vStep]
}

export function computeBasinRect(m: LayoutMetrics): WorldRect {
  return {
    left: -m.basinW * 0.5,
    top: -m.basinH * 0.5 + m.basinYOffset,
    width: m.basinW,
    height: m.basinH,
  }
}

export function computeRoomRects(m: LayoutMetrics): Record<RoomId, WorldRect> {
  const basinTop = -m.basinH * 0.5 + m.basinYOffset
  const basinBottom = m.basinH * 0.5 + m.basinYOffset
  const basinLeft = -m.basinW * 0.5
  const basinRight = m.basinW * 0.5

  const rects = {} as Record<RoomId, WorldRect>
  for (const id of ROOM_IDS) {
    const side = getEffectiveRoomSide(id, m.compact)
    if (side === 'top') {
      // Content scrolls inside the space between the header and the dock.
      const height = Math.max(1, m.h - m.dockH - m.topChrome - m.rimGap)
      rects[id] = {
        left: -m.w * 0.5,
        top: basinTop - m.rimGap - height,
        width: m.w,
        height,
      }
    } else if (side === 'bottom') {
      const height = Math.max(260, m.h - m.dockH - m.rimGap)
      rects[id] = {
        left: -m.w * 0.5,
        top: basinBottom + m.rimGap,
        width: m.w,
        height,
      }
    } else {
      const width = Math.max(320, m.w - m.dockV - m.rimGap)
      const height = Math.max(300, m.h - m.topChrome)
      rects[id] = {
        left: side === 'left' ? basinLeft - m.rimGap - width : basinRight + m.rimGap,
        top: -m.h * 0.5 + m.topChrome,
        width,
        height,
      }
    }
  }
  return rects
}

export function computePeekPosition(input: PeekAnchorInput): PeekPosition {
  const cardW = 244
  const cardH = 74 // reserve room for two lines of preview text
  const margin = 16
  const topMin = 66

  let left = input.x - cardW / 2
  let top = input.basinTop - cardH - margin
  if (input.activeSide === 'left') {
    left = input.basinLeft - cardW - margin
    top = input.y - cardH / 2
  } else if (input.activeSide === 'right') {
    left = input.basinRight + margin
    top = input.y - cardH / 2
  } else if (input.activeSide === 'bottom') {
    top = input.basinBottom + margin
  }

  const maxLeft = Math.max(margin, input.viewportW - cardW - margin)
  const maxTop = Math.max(topMin, input.viewportH - cardH - margin)
  return {
    width: cardW,
    left: Math.max(margin, Math.min(maxLeft, left)),
    top: Math.max(topMin, Math.min(maxTop, top)),
    side: input.activeSide,
  }
}
