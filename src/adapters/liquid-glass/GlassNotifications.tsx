import { Suspense, lazy, useSyncExternalStore } from 'react'
import {
  getNotificationsActivated,
  subscribeNotifications,
} from './notifications'
import type { GlassNotificationsProps } from './types'

const LazyGlassToaster = lazy(() =>
  import('@/components/liquid-glass/glass-toast').then((m) => ({
    default: m.GlassToaster,
  })),
)

/**
 * Mounts vendored <GlassToaster /> lazily only after the first notification is triggered,
 * ensuring glass-toast.tsx, glass-gather.ts, and @ui-sdk toast modules never load on Home First Paint.
 */
export function GlassNotifications({
  side = 'top',
  align = 'end',
  offset = 62,
}: GlassNotificationsProps) {
  const active = useSyncExternalStore(
    subscribeNotifications,
    getNotificationsActivated,
    () => false,
  )

  if (!active) return null

  return (
    <Suspense fallback={null}>
      <LazyGlassToaster
        side={side}
        align={align}
        offset={offset}
        gather={false}
        className="[overflow-wrap:anywhere] max-[360px]:**:data-[slot=toast-description]:text-[13px]"
      />
    </Suspense>
  )
}
