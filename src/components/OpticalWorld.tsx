import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { GlassLayer, type GlassOptics } from '@/components/liquid-glass/glass-layer'
import { Specimen } from '@/components/Specimens'
import { StudioRoom } from '@/components/StudioRoom'
import { TerrariumToy, type ToyMotionRef } from '@/components/TerrariumToys'
import { WiredGlassGarden, type GardenInputState } from '@/components/WiredGlassGarden'
import {
  ROOM_ORDER,
  ROOMS,
  UI_COPY,
  getRoomById,
  t,
  type RoomId,
  type RoomSide,
} from '@/content/portfolio'
import type { Lang } from '@/lib/i18n'
import type { ResolvedTheme } from '@/lib/theme'

interface OpticalWorldProps {
  lang: Lang
  resolvedTheme: ResolvedTheme
  activeRoom: RoomId | null
  onSelectRoom: (room: RoomId) => void
  onGoHome: () => void
}

interface ToyShape {
  w: number
  h: number
  radius: number
  isDome?: boolean
}

interface LayoutMetrics {
  w: number
  h: number
  compact: boolean
  basinW: number
  basinH: number
  basinYOffset: number
  dockH: number
  dockV: number
  topChrome: number
  rimGap: number
  dockSize: number
}

interface BlockState {
  id: RoomId
  orderIndex: number
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  homeW: number
  homeH: number
  homeRadius: number
  homeX: number
  homeY: number
  phase: number
  speed: number
  dragging: boolean
}

interface DragState {
  index: number
  pointerId: number
  startClientX: number
  startClientY: number
  offsetX: number
  offsetY: number
  moved: boolean
  samples: Array<{ x: number; y: number; t: number }>
}

// Physical real-world object proportions per industrial miniature
const WIDE_TOY_SHAPES: Record<RoomId, ToyShape> = {
  about: { w: 132, h: 132, radius: 9999, isDome: true },
  stack: { w: 152, h: 114, radius: 22 },
  'ai-rag': { w: 126, h: 126, radius: 9999, isDome: true },
  'order-flow': { w: 122, h: 146, radius: 20 },
  analytics: { w: 146, h: 118, radius: 26 },
}

const COMPACT_TOY_SHAPES: Record<RoomId, ToyShape> = {
  about: { w: 92, h: 92, radius: 9999, isDome: true },
  stack: { w: 108, h: 82, radius: 18 },
  'ai-rag': { w: 90, h: 90, radius: 9999, isDome: true },
  'order-flow': { w: 86, h: 104, radius: 14 },
  analytics: { w: 106, h: 84, radius: 20 },
}

// Balanced 2-top + 3-bottom architectural perimeter on desktop; staggered 5-item layout on mobile
const WIDE_BASIN_ANCHORS: Record<RoomId, [number, number]> = {
  about: [0.16, 0.24],
  stack: [0.84, 0.24],
  'ai-rag': [0.22, 0.74],
  'order-flow': [0.5, 0.77],
  analytics: [0.78, 0.74],
}

const COMPACT_BASIN_ANCHORS: Record<RoomId, [number, number]> = {
  about: [0.27, 0.17],
  stack: [0.73, 0.17],
  'ai-rag': [0.25, 0.65],
  'order-flow': [0.75, 0.65],
  analytics: [0.5, 0.85],
}

const DRAG_THRESHOLD_PX = 6
const MAX_FLICK_SPEED = 1100

function getToyShape(id: RoomId, compact: boolean): ToyShape {
  return (compact ? COMPACT_TOY_SHAPES : WIDE_TOY_SHAPES)[id]
}

function computeMetrics(w: number, h: number): LayoutMetrics {
  const compact = w < 860
  const topChrome = compact ? 58 : 64
  const rimGap = compact ? 14 : 24

  if (compact) {
    const basinW = Math.max(300, w - 24)
    const basinH = Math.max(480, h - topChrome - 20)
    return {
      w,
      h,
      compact: true,
      basinW,
      basinH,
      basinYOffset: 16,
      dockH: 82,
      dockV: 0,
      topChrome,
      rimGap,
      dockSize: 44,
    }
  }

  const basinW = Math.min(1248, Math.max(740, w - 32))
  const basinH = Math.min(700, Math.max(480, h - topChrome - 42))
  const dockH = w < 1040 ? 142 : 112
  const dockV = Math.min(138, Math.max(114, Math.round(w * 0.104)))

  return {
    w,
    h,
    compact: false,
    basinW,
    basinH,
    basinYOffset: 18,
    dockH,
    dockV,
    topChrome,
    rimGap,
    dockSize: 64,
  }
}

function getCameraTarget(room: RoomId | null, m: LayoutMetrics): [number, number] {
  if (!room) {
    return [m.w * 0.5, m.h * 0.5]
  }
  const side: RoomSide = m.compact ? 'top' : getRoomById(room).side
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

function getBasinBounds(m: LayoutMetrics, bw: number, bh: number) {
  const padX = m.compact ? 14 : 26
  const padTop = m.compact ? 18 : 28
  const padBottom = m.compact ? 30 : 38
  return {
    left: padX + bw * 0.5,
    right: m.basinW - padX - bw * 0.5,
    top: padTop + bh * 0.5,
    bottom: m.basinH - padBottom - bh * 0.5,
  }
}

function getHomePoint(id: RoomId, m: LayoutMetrics): [number, number] {
  const [nx, ny] = (m.compact ? COMPACT_BASIN_ANCHORS : WIDE_BASIN_ANCHORS)[id]
  const shape = getToyShape(id, m.compact)
  const bounds = getBasinBounds(m, shape.w, shape.h)
  return [
    Math.max(bounds.left, Math.min(bounds.right, nx * m.basinW)),
    Math.max(bounds.top, Math.min(bounds.bottom, ny * m.basinH)),
  ]
}

function getDockedPoint(orderIndex: number, activeRoom: RoomId, m: LayoutMetrics): [number, number] {
  const side: RoomSide = m.compact ? 'top' : getRoomById(activeRoom).side
  const offset = orderIndex - (ROOM_ORDER.length - 1) * 0.5

  if (side === 'top') {
    const step = m.compact
      ? Math.min(54, (m.basinW - 36) / ROOM_ORDER.length)
      : Math.min(84, (m.basinW - 120) / ROOM_ORDER.length)
    return [m.basinW * 0.5 + offset * step, m.dockH * 0.5]
  }

  if (side === 'bottom') {
    const step = Math.min(82, (m.basinW - 120) / ROOM_ORDER.length)
    const stripCenterY = m.w < 1040 ? m.basinH - 46 : m.basinH - m.dockH * 0.5
    return [m.basinW * 0.5 + offset * step, stripCenterY]
  }

  const vStep = Math.min(82, (m.basinH - 52) / ROOM_ORDER.length)
  if (side === 'left') {
    return [m.dockV * 0.5, m.basinH * 0.5 + offset * vStep]
  }
  return [m.basinW - m.dockV * 0.5, m.basinH * 0.5 + offset * vStep]
}

function positionWorldElements(
  m: LayoutMetrics,
  basinWrap: HTMLDivElement | null,
  roomEls: Partial<Record<RoomId, HTMLElement | null>>,
): void {
  if (basinWrap) {
    basinWrap.style.left = `${(-m.basinW * 0.5).toFixed(1)}px`
    basinWrap.style.top = `${(-m.basinH * 0.5 + m.basinYOffset).toFixed(1)}px`
    basinWrap.style.width = `${m.basinW.toFixed(1)}px`
    basinWrap.style.height = `${m.basinH.toFixed(1)}px`
  }

  const basinTop = -m.basinH * 0.5 + m.basinYOffset
  const basinBottom = m.basinH * 0.5 + m.basinYOffset
  const basinLeft = -m.basinW * 0.5
  const basinRight = m.basinW * 0.5

  for (const roomMeta of ROOMS) {
    const el = roomEls[roomMeta.id]
    if (!el) continue

    const side: RoomSide = m.compact ? 'top' : roomMeta.side
    if (side === 'top') {
      const h = Math.max(260, m.h - m.dockH - m.topChrome - m.rimGap)
      el.style.left = `${(-m.w * 0.5).toFixed(1)}px`
      el.style.top = `${(basinTop - m.rimGap - h).toFixed(1)}px`
      el.style.width = `${m.w.toFixed(1)}px`
      el.style.height = `${h.toFixed(1)}px`
    } else if (side === 'bottom') {
      const h = Math.max(260, m.h - m.dockH - m.rimGap)
      el.style.left = `${(-m.w * 0.5).toFixed(1)}px`
      el.style.top = `${(basinBottom + m.rimGap).toFixed(1)}px`
      el.style.width = `${m.w.toFixed(1)}px`
      el.style.height = `${h.toFixed(1)}px`
    } else if (side === 'left') {
      const w = Math.max(320, m.w - m.dockV - m.rimGap)
      const h = Math.max(300, m.h - m.topChrome)
      el.style.left = `${(basinLeft - m.rimGap - w).toFixed(1)}px`
      el.style.top = `${(-m.h * 0.5 + m.topChrome).toFixed(1)}px`
      el.style.width = `${w.toFixed(1)}px`
      el.style.height = `${h.toFixed(1)}px`
    } else {
      const w = Math.max(320, m.w - m.dockV - m.rimGap)
      const h = Math.max(300, m.h - m.topChrome)
      el.style.left = `${(basinRight + m.rimGap).toFixed(1)}px`
      el.style.top = `${(-m.h * 0.5 + m.topChrome).toFixed(1)}px`
      el.style.width = `${w.toFixed(1)}px`
      el.style.height = `${h.toFixed(1)}px`
    }
  }
}

export function OpticalWorld({
  lang,
  resolvedTheme,
  activeRoom,
  onSelectRoom,
  onGoHome,
}: OpticalWorldProps) {
  const [hoveredRoom, setHoveredRoom] = useState<RoomId | null>(null)
  const [draggingId, setDraggingId] = useState<RoomId | null>(null)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [settledRoom, setSettledRoom] = useState<RoomId | null>(activeRoom)
  const [ripplingId, setRipplingId] = useState<RoomId | null>(null)
  const [dockPeek, setDockPeek] = useState<{
    id: RoomId
    x: number
    y: number
    basinLeft: number
    basinRight: number
    basinTop: number
    basinBottom: number
    visible: boolean
  } | null>(null)

  const prevRoomSideRef = useRef<RoomSide | null>(
    activeRoom ? getRoomById(activeRoom).side : null,
  )
  const rippleTimerRef = useRef<number | null>(null)

  const worldRef = useRef<HTMLDivElement | null>(null)
  const basinWrapRef = useRef<HTMLDivElement | null>(null)
  const headlineRef = useRef<HTMLDivElement | null>(null)
  const roomRefs = useRef<Partial<Record<RoomId, HTMLElement | null>>>({})
  const itemRefs = useRef<(HTMLDivElement | null)[]>([])
  const lensRefs = useRef<(HTMLButtonElement | null)[]>([])

  // Per-toy live motion store so dragging physically sloshes water & tilts marble gravity!
  const toyMotionStoreRef = useRef<ToyMotionRef[]>(
    ROOMS.map(() => ({ vx: 0, vy: 0, dragging: false })),
  )

  // Live zero-re-render feed for WiredGlassGarden parallax, condensation wipe & 6-toy optical focus
  const gardenInputRef = useRef<GardenInputState>({
    pointerNx: 0.5,
    pointerNy: 0.5,
    prevPointerNx: 0.5,
    prevPointerNy: 0.5,
    pointerInside: false,
    pointerMoved: false,
    toys: ROOMS.map(() => ({ nx: 0.5, ny: 0.5, rx: 0.06, ry: 0.08, dragging: false })),
  })

  const metricsRef = useRef<LayoutMetrics>(
    computeMetrics(
      typeof window !== 'undefined' ? window.innerWidth : 1280,
      typeof window !== 'undefined' ? window.innerHeight : 800,
    ),
  )
  const camRef = useRef<{ x: number; y: number; vx: number; vy: number; initialized: boolean }>({
    x: 640,
    y: 400,
    vx: 0,
    vy: 0,
    initialized: false,
  })
  const blocksRef = useRef<BlockState[]>([])
  const dragRef = useRef<DragState | null>(null)
  const pointerWaveRef = useRef<{ x: number; y: number; vx: number; vy: number; inside: boolean }>({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    inside: false,
  })
  const returningRef = useRef(false)
  const activeRoomRef = useRef<RoomId | null>(activeRoom)
  const reducedRef = useRef(reducedMotion)

  useEffect(() => {
    activeRoomRef.current = activeRoom
    if (activeRoom !== null) {
      returningRef.current = false
    } else {
      returningRef.current = true
    }
  }, [activeRoom])

  useEffect(() => {
    reducedRef.current = reducedMotion
  }, [reducedMotion])

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  // Keep offscreen rooms inert so keyboard focus stays strictly inside the active room
  useEffect(() => {
    for (const roomMeta of ROOMS) {
      const el = roomRefs.current[roomMeta.id]
      if (!el) continue
      el.inert = activeRoom !== roomMeta.id
    }
  }, [activeRoom])

  // Two-stage arrival choreography (kiabai.me pool-motion.js): wait for camera to land,
  // or kick fast on same-side cross-fades; hold settled state during exit fade-out.
  useEffect(() => {
    const nextSide = activeRoom ? getRoomById(activeRoom).side : null
    const prevSide = prevRoomSideRef.current
    prevRoomSideRef.current = nextSide

    if (!activeRoom) {
      const clearTimer = window.setTimeout(
        () => setSettledRoom(null),
        reducedMotion ? 0 : 400,
      )
      return () => window.clearTimeout(clearTimer)
    }

    const sameSide = prevSide !== null && prevSide === nextSide
    const delayMs = reducedMotion ? 0 : sameSide ? 70 : 480

    const settleTimer = window.setTimeout(() => {
      setSettledRoom(activeRoom)
      document.getElementById('room-heading')?.focus({ preventScroll: true })
    }, delayMs)
    return () => window.clearTimeout(settleTimer)
  }, [activeRoom, reducedMotion])

  const triggerLaunchRipple = useCallback((id: RoomId) => {
    if (reducedRef.current) return
    setRipplingId(null)
    if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current)
    window.requestAnimationFrame(() => {
      setRipplingId(id)
      rippleTimerRef.current = window.setTimeout(() => setRipplingId(null), 560)
    })
  }, [])

  useEffect(() => {
    return () => {
      if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current)
    }
  }, [])

  const applyBlockDom = useCallback(
    (
      idx: number,
      x: number,
      y: number,
      bw: number,
      bh: number,
      homeRadius: number,
      m: LayoutMetrics,
      docked: boolean,
      emitMeasure: boolean,
    ) => {
      const item = itemRefs.current[idx]
      const lens = lensRefs.current[idx]
      const roomId = ROOMS[idx]?.id

      if (item) {
        item.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) translate(-50%, -50%)`
        if (!docked) {
          const overCenter =
            Math.abs(x - m.basinW * 0.5) < Math.min(320, m.basinW * 0.36) &&
            Math.abs(y - (m.basinH * 0.5 - 12)) < (m.compact ? 88 : 112)
          item.dataset.overCenter = overCenter ? 'true' : 'false'
        } else {
          item.dataset.overCenter = 'false'
        }
        item.dataset.docked = docked ? 'true' : 'false'
      }

      if (lens) {
        const pw = Math.round(bw)
        const ph = Math.round(bh)
        const key = `${pw}x${ph}`
        if (lens.dataset.sz !== key) {
          lens.dataset.sz = key
          lens.style.width = `${pw}px`
          lens.style.height = `${ph}px`
          const radius =
            roomId === 'about' || roomId === 'ai-rag'
              ? 9999
              : docked
                ? Math.round(Math.min(pw, ph) * 0.26)
                : homeRadius
          lens.style.borderRadius = radius >= 999 ? '9999px' : `${radius}px`
        }
      }

      if (emitMeasure) {
        lens?.dispatchEvent(new Event('glass-measure'))
      }
    },
    [],
  )

  // Initialize & respond to window resize
  useEffect(() => {
    const syncAll = (initial: boolean) => {
      const m = computeMetrics(window.innerWidth, window.innerHeight)
      metricsRef.current = m
      positionWorldElements(m, basinWrapRef.current, roomRefs.current)

      const [tx, ty] = getCameraTarget(activeRoomRef.current, m)
      if (!camRef.current.initialized || initial) {
        camRef.current = { x: tx, y: ty, vx: 0, vy: 0, initialized: true }
        if (worldRef.current) {
          worldRef.current.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`
        }
      }

      const isDocked = activeRoomRef.current !== null
      if (blocksRef.current.length === 0) {
        blocksRef.current = ROOMS.map((roomMeta, idx) => {
          const orderIndex = ROOM_ORDER.indexOf(roomMeta.id)
          const shape = getToyShape(roomMeta.id, m.compact)
          const [hx, hy] = getHomePoint(roomMeta.id, m)
          const [ix, iy] = isDocked
            ? getDockedPoint(orderIndex, activeRoomRef.current!, m)
            : [hx, hy]
          return {
            id: roomMeta.id,
            orderIndex,
            x: ix,
            y: iy,
            vx: 0,
            vy: 0,
            w: isDocked ? m.dockSize : shape.w,
            h: isDocked ? m.dockSize : shape.h,
            homeW: shape.w,
            homeH: shape.h,
            homeRadius: shape.radius,
            homeX: hx,
            homeY: hy,
            phase: idx * 1.15 + 0.3,
            speed: 0.56 + (idx % 3) * 0.14,
            dragging: false,
          }
        })
      } else {
        blocksRef.current.forEach((b) => {
          const shape = getToyShape(b.id, m.compact)
          const [hx, hy] = getHomePoint(b.id, m)
          b.homeW = shape.w
          b.homeH = shape.h
          b.homeRadius = shape.radius
          b.homeX = hx
          b.homeY = hy
          if (activeRoomRef.current) {
            const [dx, dy] = getDockedPoint(b.orderIndex, activeRoomRef.current, m)
            b.x = dx
            b.y = dy
            b.w = m.dockSize
            b.h = m.dockSize
          } else {
            const bounds = getBasinBounds(m, shape.w, shape.h)
            b.x = Math.max(bounds.left, Math.min(bounds.right, b.x))
            b.y = Math.max(bounds.top, Math.min(bounds.bottom, b.y))
            b.w = shape.w
            b.h = shape.h
          }
        })
      }

      blocksRef.current.forEach((b, i) =>
        applyBlockDom(i, b.x, b.y, b.w, b.h, b.homeRadius, m, isDocked, true),
      )
    }

    syncAll(true)
    const onResize = () => syncAll(false)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [applyBlockDom])

  // Unified 60 FPS Camera + Varied-Silhouette Toy Physics + Home↔Docked Morph Loop
  useEffect(() => {
    let rafId = 0
    let lastTime = performance.now()
    let elapsed = 0

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick)
      const dt = Math.min(0.04, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      elapsed += dt

      const m = metricsRef.current
      const room = activeRoomRef.current
      const isDocked = room !== null
      const reduced = reducedRef.current
      const cam = camRef.current
      const blocks = blocksRef.current
      if (blocks.length === 0) return

      // 1. Critically-damped silky spring camera flight for #world (kiabai.me-paced arrival)
      const [targetCamX, targetCamY] = getCameraTarget(room, m)
      let camMoving = false
      if (reduced) {
        cam.x = targetCamX
        cam.y = targetCamY
        cam.vx = 0
        cam.vy = 0
      } else {
        const dx = targetCamX - cam.x
        const dy = targetCamY - cam.y
        const omega = 5.4
        cam.vx += (omega * omega * dx - 2 * omega * cam.vx) * dt
        cam.vy += (omega * omega * dy - 2 * omega * cam.vy) * dt
        cam.x += cam.vx * dt
        cam.y += cam.vy * dt
        if (Math.hypot(dx, dy) < 0.35 && Math.hypot(cam.vx, cam.vy) < 1.2) {
          cam.x = targetCamX
          cam.y = targetCamY
          cam.vx = 0
          cam.vy = 0
        } else {
          camMoving = true
        }
      }

      if (worldRef.current) {
        worldRef.current.style.transform = `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0)`
      }

      // Fade basin center headline cleanly as camera flies away from Home
      const homeDist = Math.hypot(cam.x - m.w * 0.5, cam.y - m.h * 0.5)
      const away = Math.min(1, homeDist / Math.max(220, Math.min(m.w, m.h) * 0.38))
      if (headlineRef.current) {
        headlineRef.current.style.opacity = Math.max(0, 1 - away * 2.4).toFixed(3)
      }

      // 2. Update all 5 persistent living glass toys
      const sizeLerp = reduced ? 1 : 1 - Math.exp(-8.5 * dt)
      const returning = !isDocked && returningRef.current
      let allReturned = returning

      if (isDocked && room) {
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i]
          const [tx, ty] = getDockedPoint(b.orderIndex, room, m)
          if (reduced) {
            b.x = tx
            b.y = ty
            b.vx = 0
            b.vy = 0
            b.w = m.dockSize
            b.h = m.dockSize
          } else {
            const dx = tx - b.x
            const dy = ty - b.y
            const omega = 6.2
            b.vx += (omega * omega * dx - 2 * omega * b.vx) * dt
            b.vy += (omega * omega * dy - 2 * omega * b.vy) * dt
            b.x += b.vx * dt
            b.y += b.vy * dt
            if (Math.hypot(dx, dy) < 0.3 && Math.hypot(b.vx, b.vy) < 1) {
              b.x = tx
              b.y = ty
              b.vx = 0
              b.vy = 0
            }
            b.w += (m.dockSize - b.w) * sizeLerp
            b.h += (m.dockSize - b.h) * sizeLerp
          }
        }
      } else {
        const wave = pointerWaveRef.current
        const waveSpeed = Math.hypot(wave.vx, wave.vy)

        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i]
          b.w += (b.homeW - b.w) * sizeLerp
          b.h += (b.homeH - b.h) * sizeLerp
          const bounds = getBasinBounds(m, b.homeW, b.homeH)

          if (b.dragging) {
            allReturned = false
            continue
          }

          if (returning) {
            const dx = b.homeX - b.x
            const dy = b.homeY - b.y
            if (reduced) {
              b.x = b.homeX
              b.y = b.homeY
              b.vx = 0
              b.vy = 0
              b.w = b.homeW
              b.h = b.homeH
            } else {
              const omega = 8.2
              b.vx += (omega * omega * dx - 2 * omega * b.vx) * dt
              b.vy += (omega * omega * dy - 2 * omega * b.vy) * dt
              b.x += b.vx * dt
              b.y += b.vy * dt
              if (Math.hypot(dx, dy) > 1.4 || Math.hypot(b.vx, b.vy) > 6) {
                allReturned = false
              } else {
                b.x = b.homeX
                b.y = b.homeY
                b.vx = 0
                b.vy = 0
              }
            }
          } else {
            // Subtle cursor liquid-wave wake nudge near resting toys
            if (!reduced && wave.inside && waveSpeed > 180) {
              const dpx = b.x - wave.x
              const dpy = b.y - wave.y
              const dist = Math.hypot(dpx, dpy)
              const reach = Math.max(b.homeW, b.homeH) * 1.25
              if (dist > Math.min(b.homeW, b.homeH) * 0.42 && dist < reach) {
                const falloff = (1 - dist / reach) * Math.min(1, waveSpeed / 950)
                b.vx += (dpx / dist) * falloff * 125 * dt
                b.vy += (dpy / dist) * falloff * 125 * dt
              }
            }

            b.x += b.vx * dt
            b.y += b.vy * dt
            const friction = Math.exp(-2.65 * dt)
            b.vx *= friction
            b.vy *= friction
            if (Math.hypot(b.vx, b.vy) < 1.8) {
              b.vx = 0
              b.vy = 0
            }
          }

          if (b.x < bounds.left) {
            b.x = bounds.left
            if (b.vx < 0) b.vx = -b.vx * 0.58
          } else if (b.x > bounds.right) {
            b.x = bounds.right
            if (b.vx > 0) b.vx = -b.vx * 0.58
          }
          if (b.y < bounds.top) {
            b.y = bounds.top
            if (b.vy < 0) b.vy = -b.vy * 0.58
          } else if (b.y > bounds.bottom) {
            b.y = bounds.bottom
            if (b.vy > 0) b.vy = -b.vy * 0.58
          }
        }

        // Elastic pairwise collisions using each toy's own footprint radius
        const gapPad = m.compact ? 12 : 22
        for (let i = 0; i < blocks.length; i++) {
          for (let j = i + 1; j < blocks.length; j++) {
            const a = blocks[i]
            const b = blocks[j]
            const ra = (a.homeW + a.homeH) * 0.26
            const rb = (b.homeW + b.homeH) * 0.26
            const minDist = ra + rb + gapPad
            const dx = b.x - a.x
            const dy = b.y - a.y
            const dist = Math.hypot(dx, dy)
            if (dist > 0.001 && dist < minDist) {
              const nx = dx / dist
              const ny = dy / dist
              const overlap = minDist - dist

              if (a.dragging && !b.dragging) {
                b.x += nx * overlap
                b.y += ny * overlap
                b.vx += nx * Math.max(115, overlap * 16)
                b.vy += ny * Math.max(115, overlap * 16)
              } else if (b.dragging && !a.dragging) {
                a.x -= nx * overlap
                a.y -= ny * overlap
                a.vx -= nx * Math.max(115, overlap * 16)
                a.vy -= ny * Math.max(115, overlap * 16)
              } else if (!a.dragging && !b.dragging) {
                const push = overlap * 0.5
                a.x -= nx * push
                a.y -= ny * push
                b.x += nx * push
                b.y += ny * push

                const rvx = b.vx - a.vx
                const rvy = b.vy - a.vy
                const relNorm = rvx * nx + rvy * ny
                if (relNorm < 0) {
                  const impulse = (-(1 + 0.64) * relNorm) * 0.5
                  a.vx -= impulse * nx
                  a.vy -= impulse * ny
                  b.vx += impulse * nx
                  b.vy += impulse * ny
                }
              }
            }
          }
        }

        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i]
          const bounds = getBasinBounds(m, b.homeW, b.homeH)
          b.x = Math.max(bounds.left, Math.min(bounds.right, b.x))
          b.y = Math.max(bounds.top, Math.min(bounds.bottom, b.y))
        }

        wave.vx *= Math.exp(-9 * dt)
        wave.vy *= Math.exp(-9 * dt)

        if (returning && allReturned) {
          returningRef.current = false
        }
      }

      // 3. Push live inertia into internal toys + clarity focus into WiredGlassGarden + apply DOM
      const gardenToys = gardenInputRef.current.toys
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i]
        const mot = toyMotionStoreRef.current[i]
        if (mot) {
          mot.vx = b.vx
          mot.vy = b.vy
          mot.dragging = b.dragging
        }

        const gToy = gardenToys[i]
        if (gToy) {
          gToy.nx = b.x / Math.max(1, m.basinW)
          gToy.ny = b.y / Math.max(1, m.basinH)
          gToy.rx = (b.w * 0.56) / Math.max(1, m.basinW)
          gToy.ry = (b.h * 0.56) / Math.max(1, m.basinH)
          gToy.dragging = b.dragging
        }

        const speedMag = Math.hypot(b.vx, b.vy)
        const targetW = isDocked ? m.dockSize : b.homeW
        const targetH = isDocked ? m.dockSize : b.homeH
        const blockMoving =
          camMoving ||
          b.dragging ||
          speedMag > 0.5 ||
          Math.abs(b.w - targetW) > 0.4 ||
          Math.abs(b.h - targetH) > 0.4
        const driftAmp =
          reduced || m.compact || isDocked || b.dragging || returning
            ? 0
            : Math.max(0, 1 - speedMag / 160) * 3.0
        const driftX = Math.sin(elapsed * b.speed + b.phase) * driftAmp
        const driftY = Math.cos(elapsed * (b.speed * 0.84) + b.phase * 1.25) * driftAmp
        const emitMeasure = blockMoving || driftAmp > 0.01
        applyBlockDom(i, b.x + driftX, b.y + driftY, b.w, b.h, b.homeRadius, m, isDocked, emitMeasure)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [applyBlockDom])

  const handleBasinPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const basin = basinWrapRef.current
    if (!basin) return
    const rect = basin.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top

    const prev = pointerWaveRef.current
    pointerWaveRef.current = {
      x,
      y,
      vx: prev.inside ? (x - prev.x) * 40 : 0,
      vy: prev.inside ? (y - prev.y) * 40 : 0,
      inside: true,
    }

    const nx = Math.max(0, Math.min(1, x / Math.max(1, rect.width)))
    const ny = Math.max(0, Math.min(1, y / Math.max(1, rect.height)))
    const g = gardenInputRef.current
    if (!g.pointerInside) {
      g.prevPointerNx = nx
      g.prevPointerNy = ny
    }
    g.pointerNx = nx
    g.pointerNy = ny
    g.pointerInside = true
    g.pointerMoved = true
  }

  const handleBasinPointerLeave = () => {
    pointerWaveRef.current.inside = false
    gardenInputRef.current.pointerInside = false
    gardenInputRef.current.pointerMoved = false
    setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
  }

  const handleBlockPointerDown = (idx: number, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    const basin = basinWrapRef.current
    const block = blocksRef.current[idx]
    if (!basin || !block) return

    if (activeRoomRef.current !== null) {
      setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)
    returningRef.current = false
    block.dragging = true
    block.vx = 0
    block.vy = 0

    const rect = basin.getBoundingClientRect()
    const px = event.clientX - rect.left
    const py = event.clientY - rect.top

    dragRef.current = {
      index: idx,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      offsetX: block.x - px,
      offsetY: block.y - py,
      moved: false,
      samples: [{ x: block.x, y: block.y, t: event.timeStamp }],
    }
    setDraggingId(block.id)
  }

  const handleBlockPointerMove = (idx: number, event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.index !== idx || drag.pointerId !== event.pointerId) return
    const basin = basinWrapRef.current
    const block = blocksRef.current[idx]
    if (!basin || !block) return

    const movedDist = Math.hypot(
      event.clientX - drag.startClientX,
      event.clientY - drag.startClientY,
    )
    if (!drag.moved && movedDist >= DRAG_THRESHOLD_PX) {
      drag.moved = true
    }

    const m = metricsRef.current
    const rect = basin.getBoundingClientRect()
    const bounds = getBasinBounds(m, block.homeW, block.homeH)
    const nextX = Math.max(bounds.left, Math.min(bounds.right, event.clientX - rect.left + drag.offsetX))
    const nextY = Math.max(bounds.top, Math.min(bounds.bottom, event.clientY - rect.top + drag.offsetY))

    const prevSample = drag.samples[drag.samples.length - 1]
    const dtInst = Math.max(0.012, (event.timeStamp - prevSample.t) / 1000)
    block.vx = (nextX - block.x) / dtInst
    block.vy = (nextY - block.y) / dtInst
    block.x = nextX
    block.y = nextY

    drag.samples.push({ x: nextX, y: nextY, t: event.timeStamp })
    while (drag.samples.length > 2 && event.timeStamp - drag.samples[0].t > 75) {
      drag.samples.shift()
    }
  }

  const handleBlockPointerUp = (idx: number, event: ReactPointerEvent<HTMLButtonElement>) => {
    const block = blocksRef.current[idx]
    if (!block) return

    if (activeRoomRef.current !== null) {
      if (event.type === 'pointerup' && event.button === 0) {
        setDockPeek((prev) => (prev ? { ...prev, visible: false } : null))
        onSelectRoom(block.id)
      }
      return
    }

    const drag = dragRef.current
    if (!drag || drag.index !== idx || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    setDraggingId(null)
    block.dragging = false

    if (event.type === 'pointercancel') return

    if (!drag.moved) {
      triggerLaunchRipple(block.id)
      onSelectRoom(block.id)
      return
    }

    const first = drag.samples[0]
    const last = drag.samples[drag.samples.length - 1]
    const dtSec = Math.max(0.012, (last.t - first.t) / 1000)
    let vx = (last.x - first.x) / dtSec
    let vy = (last.y - first.y) / dtSec
    const mag = Math.hypot(vx, vy)
    if (mag > MAX_FLICK_SPEED) {
      vx = (vx / mag) * MAX_FLICK_SPEED
      vy = (vy / mag) * MAX_FLICK_SPEED
    }
    block.vx = vx
    block.vy = vy
  }

  const isDark = resolvedTheme === 'dark'
  const previewRoom = !activeRoom && !draggingId && hoveredRoom ? getRoomById(hoveredRoom) : null

  const previewEyebrow = previewRoom
    ? previewRoom.id === 'about'
      ? lang === 'zh'
        ? '个人简介'
        : 'Profile'
      : previewRoom.id === 'stack'
        ? lang === 'zh'
          ? '工程能力'
          : 'Capabilities'
        : lang === 'zh'
          ? '代表项目'
          : 'Selected Work'
    : lang === 'zh'
      ? '香港 · 远程办公'
      : 'Hong Kong · Remote'

  const centerTitle = previewRoom ? t(previewRoom.label, lang) : t(UI_COPY.heroTitle, lang)
  const centerSub = previewRoom
    ? t(previewRoom.previewSub, lang)
    : t(UI_COPY.heroSubtitle, lang)

  const loupeOptics = useMemo<GlassOptics>(
    () => ({
      bendMode: 'bezel',
      bendDepth: 0.62,
      refraction: 2.55,
      dispersion: 0.68,
      zoom: 1.32,
      rimShine: 0.96,
      saturation: 1.28,
      light: 0.94,
      cursorLight: true,
      dark: {
        tintColor: '#1a2734',
        tint: 0.08,
        borderColor: '#ffffff',
        borderAlpha: 0.42,
      },
    }),
    [],
  )

  const domeOptics = useMemo<GlassOptics>(
    () => ({
      bendMode: 'bezel',
      bendDepth: 0.52,
      refraction: 2.05,
      dispersion: 0.5,
      zoom: 1.1,
      rimShine: 0.9,
      saturation: 1.18,
      light: 0.9,
      cursorLight: true,
      dark: {
        tintColor: '#1e2c3a',
        tint: 0.14,
        borderColor: '#ffffff',
        borderAlpha: 0.36,
      },
    }),
    [],
  )

  const paperweightOptics = useMemo<GlassOptics>(
    () => ({
      bendMode: 'bezel',
      bendDepth: 0.46,
      refraction: 2.18,
      dispersion: 0.56,
      zoom: 1.12,
      rimShine: 0.9,
      saturation: 1.22,
      light: 0.88,
      cursorLight: true,
      dark: {
        tintColor: '#1d2b38',
        tint: 0.14,
        borderColor: '#ffffff',
        borderAlpha: 0.4,
      },
    }),
    [],
  )

  const blockOptics = useMemo<GlassOptics>(
    () => ({
      bendMode: 'bezel',
      bendDepth: 0.36,
      refraction: 1.98,
      dispersion: 0.48,
      zoom: 1.09,
      rimShine: 0.82,
      saturation: 1.2,
      light: 0.84,
      cursorLight: true,
      dark: {
        tintColor: '#1e2c3a',
        tint: 0.16,
        borderColor: '#ffffff',
        borderAlpha: 0.38,
      },
    }),
    [],
  )

  const peekVisible = Boolean(
    activeRoom && dockPeek && dockPeek.visible && dockPeek.id !== activeRoom,
  )
  const peekRoom = dockPeek ? getRoomById(dockPeek.id) : null
  const activeSide: RoomSide = activeRoom ? getRoomById(activeRoom).side : 'top'
  const peekStyle = dockPeek
    ? (() => {
        const cardW = 244
        const cardH = 74
        let left = dockPeek.x - cardW / 2
        let top = dockPeek.basinTop - cardH - 16
        if (activeSide === 'left') {
          left = dockPeek.basinLeft - cardW - 16
          top = dockPeek.y - cardH / 2
        } else if (activeSide === 'right') {
          left = dockPeek.basinRight + 16
          top = dockPeek.y - cardH / 2
        } else if (activeSide === 'bottom') {
          top = dockPeek.basinBottom + 16
        }
        left = Math.max(16, Math.min(window.innerWidth - cardW - 16, left))
        top = Math.max(66, Math.min(window.innerHeight - cardH - 16, top))
        return {
          transform: `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) scale(${peekVisible ? 1 : 0.96})`,
          '--peek-accent': peekRoom?.accentHex,
        } as CSSProperties
      })()
    : undefined

  return (
    <main className="studio-viewport">
      <div className="room-ambient-wash" aria-hidden="true" />

      <div ref={worldRef} className="world">
        {/* CENTER: Recessed Live Optical Glass Terrarium Basin */}
        <div
          ref={basinWrapRef}
          className={`optical-basin-shell ${activeRoom ? 'is-docked' : 'is-home'}`}
          onPointerMove={handleBasinPointerMove}
          onPointerLeave={handleBasinPointerLeave}
          onClick={(event) => {
            if ((event.target as Element).closest('.glass-block-item, button')) return
            if (activeRoom) {
              onGoHome()
            }
          }}
          onDoubleClick={(event) => {
            if ((event.target as Element).closest('.glass-block-item, button')) return
            if (!activeRoom) {
              returningRef.current = true
            }
          }}
          role={activeRoom ? 'button' : undefined}
          tabIndex={activeRoom ? 0 : undefined}
          aria-label={activeRoom ? t(UI_COPY.homeAria, lang) : undefined}
          onKeyDown={(event) => {
            if (activeRoom && (event.key === 'Enter' || event.key === ' ')) {
              if ((event.target as Element).closest('.glass-block-item')) return
              event.preventDefault()
              onGoHome()
            }
          }}
        >
          <div className="optical-basin relative isolate h-full w-full overflow-hidden">
            {/* Real-world WebGL2 wired hammered conservatory glass + depth-blurred swaying foliage + condensation wipe */}
            <WiredGlassGarden
              theme={resolvedTheme}
              docked={activeRoom !== null}
              reducedMotion={reducedMotion}
              inputRef={gardenInputRef}
            />

            {/* Center headline etched cleanly on the sunlit / moonlit conservatory clearing */}
            <div ref={headlineRef} className="stage-center">
              <p className="stage-eyebrow">{previewEyebrow}</p>
              <h1 className="stage-title">{centerTitle}</h1>
              <p className="stage-sub">{centerSub}</p>
            </div>

            {/* THE 6 LIVING GLASS TERRARIUM TOYS (Home toys === Calm Docked Jewels!) */}
            <nav
              id="stage-nav"
              className="glass-blocks-layer"
              aria-label={lang === 'zh' ? '作品集空间导航' : 'Portfolio rooms navigation'}
            >
              {ROOMS.map((roomMeta, idx) => {
                const shape = getToyShape(roomMeta.id, false)
                const isSelected = activeRoom === roomMeta.id
                const isDragging = draggingId === roomMeta.id
                const isLoupe = roomMeta.id === 'ai-rag'
                const isTicket = roomMeta.id === 'order-flow'
                const labelText = t(roomMeta.label, lang)
                const subText = t(roomMeta.previewSub, lang)

                return (
                  <div
                    key={roomMeta.id}
                    ref={(el) => {
                      itemRefs.current[idx] = el
                    }}
                    className={`glass-block-item toy-${roomMeta.id} ${isDragging ? 'is-dragging' : ''} ${isSelected ? 'is-selected' : ''}`}
                    style={{ '--block-accent': roomMeta.accentHex } as CSSProperties}
                  >
                    <div className="toy-vessel-wrap">
                      {/* Directional cast shadow grounding the physical object onto the wired glass */}
                      <span className="toy-floor-shadow" aria-hidden="true" />

                      {/* Subtle optical launch ripple on entering a room (echoes kiabai.me ringAt) */}
                      {ripplingId === roomMeta.id && (
                        <span className="toy-launch-ripple" aria-hidden="true" />
                      )}

                      {/* Jeweler's Loupe machined swing-out anodized handle lug */}
                      {isLoupe && (
                        <span className="loupe-handle-lug" aria-hidden="true">
                          <i />
                        </span>
                      )}

                      <button
                        ref={(el) => {
                          lensRefs.current[idx] = el
                        }}
                        type="button"
                        data-glass-host=""
                        className={`glass-block-lens ${shape.isDome ? 'is-dome' : ''} ${isSelected ? 'is-selected' : ''}`}
                        aria-current={isSelected ? 'page' : undefined}
                        aria-label={`${labelText} — ${subText}`}
                        onPointerDown={(event) => handleBlockPointerDown(idx, event)}
                        onPointerMove={(event) => handleBlockPointerMove(idx, event)}
                        onPointerUp={(event) => handleBlockPointerUp(idx, event)}
                        onPointerCancel={(event) => handleBlockPointerUp(idx, event)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            if (!activeRoom) triggerLaunchRipple(roomMeta.id)
                            onSelectRoom(roomMeta.id)
                          }
                        }}
                        onMouseEnter={(event) => {
                          setHoveredRoom(roomMeta.id)
                          if (activeRoom && activeRoom !== roomMeta.id && window.innerWidth >= 860) {
                            const rect = event.currentTarget.getBoundingClientRect()
                            const basinRect = basinWrapRef.current?.getBoundingClientRect()
                            setDockPeek({
                              id: roomMeta.id,
                              x: rect.left + rect.width / 2,
                              y: rect.top + rect.height / 2,
                              basinLeft: basinRect?.left ?? rect.left - 32,
                              basinRight: basinRect?.right ?? rect.right + 32,
                              basinTop: basinRect?.top ?? rect.top - 24,
                              basinBottom: basinRect?.bottom ?? rect.bottom + 24,
                              visible: true,
                            })
                          }
                        }}
                        onMouseLeave={() => {
                          setHoveredRoom((prev) => (prev === roomMeta.id ? null : prev))
                          setDockPeek((prev) =>
                            prev && prev.id === roomMeta.id ? { ...prev, visible: false } : prev,
                          )
                        }}
                        onFocus={() => setHoveredRoom(roomMeta.id)}
                        onBlur={() => setHoveredRoom((prev) => (prev === roomMeta.id ? null : prev))}
                      >
                        <GlassLayer
                          material="clear"
                          backdrop=".optical-basin"
                          live
                          swell
                          pull={false}
                          blur={isLoupe ? 0.08 : isTicket ? 0.16 : 0.3}
                          tint={isLoupe ? 0.04 : isTicket ? (isDark ? 0.1 : 0.05) : isDark ? 0.14 : 0.07}
                          except=".glass-block-item"
                          optics={
                            isLoupe
                              ? loupeOptics
                              : isTicket
                                ? paperweightOptics
                                : shape.isDome
                                  ? domeOptics
                                  : blockOptics
                          }
                        />
                        <div className="toy-inner-stage">
                          <TerrariumToy
                            id={roomMeta.id}
                            toyIndex={idx}
                            theme={resolvedTheme}
                            docked={activeRoom !== null}
                            reducedMotion={reducedMotion}
                            motionStoreRef={toyMotionStoreRef}
                          />
                        </div>
                      </button>
                    </div>

                    <span className="glass-block-label" aria-hidden="true">
                      {labelText}
                    </span>
                  </div>
                )
              })}
            </nav>
          </div>
        </div>

        {/* 4-SIDED ATTACHED SPATIAL ROOMS */}
        {ROOMS.map((roomMeta) => {
          const isActive = activeRoom === roomMeta.id
          const isSettled = settledRoom === roomMeta.id
          return (
            <section
              key={roomMeta.id}
              ref={(el) => {
                roomRefs.current[roomMeta.id] = el
              }}
              className={`room side-${roomMeta.side} ${isActive ? 'active' : ''} ${isSettled ? 'settled' : ''}`}
              aria-hidden={!isActive}
              aria-label={t(roomMeta.label, lang)}
            >
              <StudioRoom
                room={roomMeta.id}
                active={isActive}
                settled={isSettled}
                lang={lang}
                onSelectRoom={onSelectRoom}
              />
            </section>
          )
        })}
      </div>

      {/* Persistent smoothly sliding & cross-fading hover .peek preview card */}
      {peekRoom && (
        <div
          className={`peek ${peekVisible ? 'on' : ''}`}
          data-side={activeSide}
          style={peekStyle}
          aria-hidden="true"
        >
          <span
            className="peek-specimen"
            style={{ '--peek-accent': peekRoom.accentHex } as CSSProperties}
          >
            <Specimen id={peekRoom.id} className="size-9" />
          </span>
          <div className="peek-cap">
            <b>{t(peekRoom.label, lang)}</b>
            <span>{t(peekRoom.previewSub, lang)}</span>
          </div>
        </div>
      )}
    </main>
  )
}
