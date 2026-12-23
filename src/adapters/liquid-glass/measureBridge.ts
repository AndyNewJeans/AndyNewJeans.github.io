let raf1 = 0
let raf2 = 0
let activeWaiters = 0
let pendingRoot: ParentNode | null = null

export function measureGlassHost(el: HTMLElement | null | undefined): void {
  if (!el) return
  el.dispatchEvent(new Event('glass-measure'))
}

function flushMeasureAll(root: ParentNode): void {
  const hosts = root.querySelectorAll<HTMLElement>('[data-glass-host]')
  for (const host of hosts) {
    measureGlassHost(host)
  }
}

/**
 * Coalesced double-rAF re-measurement for all [data-glass-host] elements.
 * Skips redundant overlapping calls while a cycle is already queued.
 */
export function scheduleGlassMeasureAll(root?: ParentNode): () => void {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    return () => {}
  }

  pendingRoot = root ?? document
  activeWaiters++

  if (raf1 === 0 && raf2 === 0) {
    raf1 = window.requestAnimationFrame(() => {
      raf1 = 0
      raf2 = window.requestAnimationFrame(() => {
        raf2 = 0
        activeWaiters = 0
        const target = pendingRoot ?? document
        pendingRoot = null
        flushMeasureAll(target)
      })
    })
  }

  let cancelled = false
  return () => {
    if (cancelled) return
    cancelled = true
    activeWaiters = Math.max(0, activeWaiters - 1)
    if (activeWaiters === 0) {
      if (raf1 !== 0) {
        window.cancelAnimationFrame(raf1)
        raf1 = 0
      }
      if (raf2 !== 0) {
        window.cancelAnimationFrame(raf2)
        raf2 = 0
      }
      pendingRoot = null
    }
  }
}
