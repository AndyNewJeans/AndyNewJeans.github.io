import { useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { prefersReducedMotion } from '@/platform'
import type { ProductTour, TourScreen } from './types'

type Press = {
  id: number
  x: number
  y: number
  left: number
  top: number
  time: number
}

type Snapshot = {
  image: HTMLSpanElement
  bounds: DOMRect
}

type Zoom = {
  point: TourScreen['detail']
  anchor?: readonly [number, number]
}

// A swipe already moves the strip. If Chromium also starts a fling it can
// consume the next tap, even on the toolbar. Leave vertical moves and pinches alone.
function captureSwipe(frame: HTMLButtonElement) {
  function onTouchMove(event: TouchEvent) {
    if (event.cancelable && event.touches.length === 1 && frame.hasAttribute('data-dragging')) {
      event.preventDefault()
    }
  }
  frame.addEventListener('touchmove', onTouchMove, { passive: false })
  return () => frame.removeEventListener('touchmove', onTouchMove)
}

// Store the reading position in image coordinates. A resize can clamp native
// scroll offsets before ResizeObserver runs. Only user pans update the point.
function trackDetail(frame: HTMLButtonElement, screen: TourScreen, zoom: Zoom) {
  const [ax, ay] = zoom.anchor ?? [.5, .5]
  let x = zoom.point[0] / screen.width
  let y = zoom.point[1] / screen.height
  let width: number, height: number, left: number, top: number

  function position() {
    width = frame.clientWidth
    height = frame.clientHeight
    frame.scrollLeft = frame.scrollWidth * x - width * ax
    frame.scrollTop = frame.scrollHeight * y - height * ay
    left = frame.scrollLeft
    top = frame.scrollTop
  }

  function pan() {
    if (frame.clientWidth !== width || frame.clientHeight !== height) return
    if (frame.scrollLeft !== left) x = (frame.scrollLeft + width * ax) / frame.scrollWidth
    if (frame.scrollTop !== top) y = (frame.scrollTop + height * ay) / frame.scrollHeight
    left = frame.scrollLeft
    top = frame.scrollTop
  }

  position()
  const resize = new ResizeObserver(position)
  resize.observe(frame)
  frame.addEventListener('scroll', pan)
  return () => {
    resize.disconnect()
    frame.removeEventListener('scroll', pan)
  }
}

function animatePhoto(snapshot: Snapshot | null) {
  // The same photo can be zooming, returning to fit or leaving the frame.
  // Animate that element from its actual last position, even if interrupted.
  if (!snapshot) return
  const { image, bounds: from } = snapshot
  image.getAnimations().forEach(animation => animation.cancel())
  if (prefersReducedMotion()) return
  const to = image.getBoundingClientRect()
  if (!from.width || !to.width) return
  const dx = from.x - to.x + (from.width - to.width) / 2
  const dy = from.y - to.y + (from.height - to.height) / 2
  image.animate([
    { transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width})` },
    { transform: 'none' },
  ], { duration: 310, easing: 'cubic-bezier(.2,.8,.2,1)' })
}

export function useTourCanvas(screens: ProductTour['screens'], initialIndex: number, initialZoom: boolean) {
  const canvas = useRef<HTMLButtonElement>(null)
  const photo = useRef<HTMLSpanElement>(null)
  const before = useRef<Snapshot | null>(null)
  const press = useRef<Press | null>(null)
  const moved = useRef(false)
  // Keep keys continuous across the end of the gallery, in both directions.
  const [page, setPage] = useState(initialIndex)
  const wrap = (slot: number) => ((slot % screens.length) + screens.length) % screens.length
  const index = wrap(page)
  const screen = screens[index]!
  const slides = [-1, 0, 1].map(offset => ({
    key: page + offset, offset, item: screens[wrap(page + offset)]!,
  }))
  const [zoom, setZoom] = useState<Zoom | null>(initialZoom ? { point: screen.detail } : null)

  function release() {
    press.current = null
    canvas.current?.removeAttribute('data-dragging')
    canvas.current?.style.removeProperty('--drag')
  }

  function rememberPhoto() {
    const image = photo.current!
    before.current = { image, bounds: image.getBoundingClientRect() }
  }

  function step(delta: number) {
    if (zoom) rememberPhoto()
    release()
    setZoom(null)
    setPage(current => current + delta)
  }

  function toggle(target: Zoom = { point: screen.detail }) {
    rememberPhoto()
    setZoom(zoom ? null : target)
  }

  useLayoutEffect(() => {
    const frame = canvas.current!
    const stop = zoom ? trackDetail(frame, screen, zoom) : captureSwipe(frame)
    animatePhoto(before.current)
    before.current = null
    return stop
  }, [screen, zoom])

  function onClick(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail && moved.current) return
    if (zoom || !event.detail) return toggle()
    const bounds = photo.current!.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width
    const y = (event.clientY - bounds.top) / bounds.height
    if (x < 0 || x > 1 || y < 0 || y > 1) return
    const rect = event.currentTarget.getBoundingClientRect()
    toggle({
      point: [x * screen.width, y * screen.height],
      anchor: [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height],
    })
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    moved.current = false
    // Let the browser handle touch momentum while reading a magnified screenshot.
    if (zoom && event.pointerType === 'touch') return
    const frame = event.currentTarget
    frame.setPointerCapture(event.pointerId)
    press.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: frame.scrollLeft, top: frame.scrollTop, time: event.timeStamp,
    }
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const start = press.current
    if (start?.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!moved.current && Math.hypot(dx, dy) < 6) return
    moved.current = true
    if (!zoom && Math.abs(dy) > Math.abs(dx)) return release()
    const frame = event.currentTarget
    if (zoom) {
      frame.scrollLeft = start.left - dx
      frame.scrollTop = start.top - dy
    } else {
      frame.setAttribute('data-dragging', '')
      frame.style.setProperty('--drag', dx + 'px')
    }
  }

  function onPointerUp(event: PointerEvent<HTMLButtonElement>) {
    const start = press.current
    if (start?.id !== event.pointerId) return
    if (zoom || !moved.current) return release()

    const dx = event.clientX - start.x
    const distance = Math.abs(dx)
    // A fast flick can travel less than a deliberate drag. Both must be
    // predominantly horizontal, and neither should turn a tap into a swipe.
    const drag = Math.min(90, event.currentTarget.clientWidth * .16)
    const flick = Math.max(24, (event.timeStamp - start.time) * .45)
    const threshold = Math.max(Math.abs(event.clientY - start.y), Math.min(drag, flick))
    if (distance > threshold) step(dx < 0 ? 1 : -1)
    else release()
  }

  return {
    canvas, photo, index, slides, screen, zoomed: !!zoom, step, toggle,
    events: { onClick, onPointerDown, onPointerMove, onPointerUp, onPointerCancel: release, onLostPointerCapture: release },
  }
}
