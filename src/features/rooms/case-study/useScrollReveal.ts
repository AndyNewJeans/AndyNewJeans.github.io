import { useEffect, type RefObject } from 'react'
import { prefersReducedMotion } from '@/platform'
import { ROOM_EXIT_HOLD_MS } from '../../roomMotion'

export interface UseScrollRevealOptions {
  readonly active: boolean
  readonly settled: boolean
}

function resetAfterExit(nodes: HTMLElement[]) {
  const visible = nodes.filter(node => node.classList.contains('in'))
  if (!visible.length) return
  const timer = window.setTimeout(() => {
    for (const node of visible) node.classList.remove('in')
  }, ROOM_EXIT_HOLD_MS)
  return () => window.clearTimeout(timer)
}

export function useScrollReveal(
  scrollerRef: RefObject<HTMLElement | null>,
  { active, settled }: UseScrollRevealOptions,
): void {
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return

    const nodes = Array.from(scroller.querySelectorAll<HTMLElement>('[data-rise]'))
    if (nodes.length === 0) return

    if (!active) return resetAfterExit(nodes)
    if (!settled) return

    const reduced = prefersReducedMotion()

    if (reduced || typeof IntersectionObserver === 'undefined') {
      for (const node of nodes) {
        node.classList.add('in')
      }
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in')
            observer.unobserve(entry.target)
          }
        }
      },
      { root: scroller, threshold: 0.14 },
    )

    for (const node of nodes) {
      observer.observe(node)
    }

    return () => observer.disconnect()
  }, [scrollerRef, active, settled])
}
