import { useMemo, useSyncExternalStore } from 'react'

export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.(REDUCED_MOTION).matches
}

// A null query leaves inactive rooms unsubscribed.
export function useMediaQuery(query: string | null): boolean {
  const store = useMemo(() => {
    const media = query && typeof window !== 'undefined' ? window.matchMedia?.(query) : null
    return {
      read: () => media?.matches ?? false,
      subscribe(onChange: () => void) {
        if (!media) return () => {}
        media.addEventListener('change', onChange)
        return () => media.removeEventListener('change', onChange)
      },
    }
  }, [query])
  return useSyncExternalStore(store.subscribe, store.read, () => false)
}
