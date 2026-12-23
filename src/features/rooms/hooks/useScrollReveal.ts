import { useEffect, type RefObject } from 'react'

export interface UseScrollRevealOptions {
  readonly active: boolean
  readonly settled: boolean
  readonly enabled?: boolean
}

export function useScrollReveal(
  scrollerRef: RefObject<HTMLElement | null>,
  { active, settled, enabled = true }: UseScrollRevealOptions,
): void {
  useEffect(() => {
    if (!enabled) return
    const scroller = scrollerRef.current
    if (!scroller) return

    const nodes = Array.from(scroller.querySelectorAll<HTMLElement>('[data-rise]'))
    if (nodes.length === 0) return

    if (!active) {
      const resetTimer = window.setTimeout(() => {
        for (const node of nodes) {
          node.classList.remove('in')
        }
      }, 440)
      return () => window.clearTimeout(resetTimer)
    }

    if (!settled) return

    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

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
  }, [scrollerRef, active, settled, enabled])
}
