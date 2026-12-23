import { useSyncExternalStore } from 'react'

export interface HongKongTimeSnapshot {
  readonly hours: number
  readonly minutes: number
  readonly seconds: number
  readonly time: string
  readonly hourAngle: number
  readonly minuteAngle: number
  readonly secondAngle: number
  readonly turns: number
}

export interface HongKongClockStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => HongKongTimeSnapshot
  readonly refresh: () => void
  readonly getSubscriberCount: () => number
  readonly isRunning: () => boolean
}

const HK_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Hong_Kong',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

function readParts(now: Date): { hours: number; minutes: number; seconds: number } {
  const parts = HK_TIME_FORMATTER.formatToParts(now)
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12')
  const hours = rawHour % 24
  const minutes = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  const seconds = Number(parts.find((p) => p.type === 'second')?.value ?? '0')
  return { hours, minutes, seconds }
}

function createSnapshot(
  now: Date,
  prev: HongKongTimeSnapshot | null,
): HongKongTimeSnapshot {
  const { hours, minutes, seconds } = readParts(now)

  if (
    prev !== null &&
    prev.hours === hours &&
    prev.minutes === minutes &&
    prev.seconds === seconds
  ) {
    return prev
  }

  const turns =
    prev === null ? 0 : seconds < prev.seconds ? prev.turns + 1 : prev.turns

  return {
    hours,
    minutes,
    seconds,
    time: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
    hourAngle: ((hours % 12) + minutes / 60) * 30,
    minuteAngle: (minutes + seconds / 60) * 6,
    secondAngle: turns * 360 + seconds * 6,
    turns,
  }
}

export function createHongKongClockStore(
  getNow: () => Date = () => new Date(),
  intervalMs = 1000,
): HongKongClockStore {
  const listeners = new Set<() => void>()
  let snapshot = createSnapshot(getNow(), null)
  let timerId: ReturnType<typeof setInterval> | null = null
  let visibilityAttached = false

  const emit = () => {
    for (const listener of listeners) {
      listener()
    }
  }

  const refresh = () => {
    const next = createSnapshot(getNow(), snapshot)
    if (next !== snapshot) {
      snapshot = next
      emit()
    }
  }

  const stopTimer = () => {
    if (timerId !== null) {
      clearInterval(timerId)
      timerId = null
    }
  }

  const startTimer = () => {
    if (timerId !== null || listeners.size === 0) return
    if (typeof document !== 'undefined' && document.hidden) return
    timerId = setInterval(refresh, intervalMs)
  }

  const handleVisibilityChange = () => {
    if (typeof document === 'undefined') return
    if (document.hidden) {
      stopTimer()
    } else if (listeners.size > 0) {
      refresh()
      startTimer()
    }
  }

  const attachVisibility = () => {
    if (visibilityAttached || typeof document === 'undefined') return
    document.addEventListener('visibilitychange', handleVisibilityChange)
    visibilityAttached = true
  }

  const detachVisibility = () => {
    if (!visibilityAttached || typeof document === 'undefined') return
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    visibilityAttached = false
  }

  const subscribe = (listener: () => void) => {
    const wasEmpty = listeners.size === 0
    listeners.add(listener)

    if (wasEmpty) {
      attachVisibility()
      const next = createSnapshot(getNow(), snapshot)
      if (next !== snapshot) {
        snapshot = next
      }
      startTimer()
    }

    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) {
        stopTimer()
        detachVisibility()
      }
    }
  }

  return {
    subscribe,
    getSnapshot: () => snapshot,
    refresh,
    getSubscriberCount: () => listeners.size,
    isRunning: () => timerId !== null,
  }
}

export const hkClockStore = createHongKongClockStore()

const noopSubscribe = () => () => {}

export function useHongKongTime(active = true): HongKongTimeSnapshot {
  return useSyncExternalStore(
    active ? hkClockStore.subscribe : noopSubscribe,
    hkClockStore.getSnapshot,
    hkClockStore.getSnapshot,
  )
}
