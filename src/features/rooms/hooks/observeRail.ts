const SCROLL_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  ' ',
  'Spacebar',
  'Home',
  'End',
])

function isScrollKey(event: KeyboardEvent): boolean {
  return SCROLL_KEYS.has(event.key) || event.code === 'Space'
}

interface RailObserver {
  scroller: HTMLElement
  rail: HTMLElement | null
  buttons: Iterable<HTMLButtonElement | null>
  measure: (contentChanged: boolean) => void
  scroll: () => void
  cancelJump: () => void
}

// One active room owns the observers, scroll frame and user input listeners.
// A geometry change supersedes any queued frame based on the old section stops.
export function observeRail({ scroller, rail, buttons, measure, scroll, cancelJump }: RailObserver) {
  let disposed = false
  let frame = 0

  function cancelFrame() {
    if (frame) window.cancelAnimationFrame(frame)
    frame = 0
  }

  function invalidate(contentChanged: boolean) {
    if (disposed) return
    cancelFrame()
    measure(contentChanged)
  }

  function onScroll() {
    if (disposed || frame) return
    frame = window.requestAnimationFrame(() => {
      frame = 0
      if (!disposed) scroll()
    })
  }

  function onKeyDown(event: KeyboardEvent) {
    if (isScrollKey(event)) cancelJump()
  }

  const resize = () => invalidate(true)
  const content = new Set<Element>([
    scroller,
    ...scroller.querySelectorAll('.case-story, .project-frame, [data-sec]'),
  ])
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => {
    invalidate(entries.some(entry => content.has(entry.target)))
  })
  for (const element of content) observer?.observe(element)
  if (rail) observer?.observe(rail)
  for (const button of buttons) {
    if (button) observer?.observe(button)
  }
  void document.fonts?.ready.then(() => invalidate(false))

  window.addEventListener('resize', resize)
  window.addEventListener('keydown', onKeyDown)
  scroller.addEventListener('scroll', onScroll, { passive: true })
  const interruptions = ['wheel', 'touchstart', 'pointerdown']
  for (const event of interruptions) scroller.addEventListener(event, cancelJump, { passive: true })

  return () => {
    disposed = true
    cancelFrame()
    observer?.disconnect()
    window.removeEventListener('resize', resize)
    window.removeEventListener('keydown', onKeyDown)
    scroller.removeEventListener('scroll', onScroll)
    for (const event of interruptions) scroller.removeEventListener(event, cancelJump)
  }
}
