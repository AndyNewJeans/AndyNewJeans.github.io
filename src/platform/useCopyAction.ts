import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

export type CopyActionStatus = 'idle' | 'pending' | 'success' | 'error'

export interface UseCopyActionOptions {
  readonly idleLabel: ReactNode
  readonly pendingLabel: ReactNode
  readonly successLabel: ReactNode
  readonly errorLabel?: ReactNode | undefined
  readonly onCopy: () => Promise<void> | void
  readonly onCopySuccess?: (() => void) | undefined
  readonly onCopyError?: ((error: Error) => void) | undefined
  readonly resetAfter?: number | undefined
}

export interface UseCopyActionResult {
  readonly status: CopyActionStatus
  readonly label: ReactNode
  readonly announcement: ReactNode
  readonly isBusy: boolean
  readonly isLocked: boolean
  readonly touched: boolean
  readonly trigger: () => void
}

const DEFAULT_RESET_AFTER = 2200

function normalizeCopyError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

function resolveCopyActionLabels(
  status: CopyActionStatus,
  idleLabel: ReactNode,
  pendingLabel: ReactNode,
  successLabel: ReactNode,
  errorLabel: ReactNode | undefined,
): { readonly label: ReactNode; readonly announcement: ReactNode } {
  switch (status) {
    case 'pending':
      return { label: pendingLabel, announcement: pendingLabel }
    case 'success':
      return { label: successLabel, announcement: successLabel }
    case 'error':
      return { label: errorLabel ?? idleLabel, announcement: errorLabel ?? '' }
    case 'idle':
      return { label: idleLabel, announcement: '' }
  }
}

export function useCopyAction({
  idleLabel,
  pendingLabel,
  successLabel,
  errorLabel,
  onCopy,
  onCopySuccess,
  onCopyError,
  resetAfter = DEFAULT_RESET_AFTER,
}: UseCopyActionOptions): UseCopyActionResult {
  const [status, setStatus] = useState<CopyActionStatus>('idle')
  const [touched, setTouched] = useState(false)

  const aliveRef = useRef(true)
  const runIdRef = useRef(0)
  const statusRef = useRef<CopyActionStatus>('idle')
  const timerRef = useRef<number | null>(null)
  const callbacksRef = useRef({ onCopySuccess, onCopyError })

  useEffect(() => {
    callbacksRef.current = { onCopySuccess, onCopyError }
  }, [onCopySuccess, onCopyError])

  const clearResetTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      runIdRef.current += 1
      clearResetTimer()
    }
  }, [clearResetTimer])

  const scheduleReset = useCallback(
    (id: number) => {
      clearResetTimer()
      if (resetAfter <= 0) return
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (!aliveRef.current || id !== runIdRef.current) return
        statusRef.current = 'idle'
        setStatus('idle')
      }, resetAfter)
    },
    [clearResetTimer, resetAfter],
  )

  const trigger = useCallback(() => {
    if (statusRef.current === 'pending' || statusRef.current === 'success') return

    clearResetTimer()
    const id = ++runIdRef.current
    const isCurrent = () => aliveRef.current && id === runIdRef.current

    statusRef.current = 'pending'
    setTouched(true)
    setStatus('pending')

    // Invoke synchronously inside the click gesture so clipboard APIs keep user activation.
    let work: Promise<void>
    try {
      work = Promise.resolve(onCopy())
    } catch (error: unknown) {
      work = Promise.reject(error)
    }

    work.then(
      () => {
        if (!isCurrent()) return
        statusRef.current = 'success'
        setStatus('success')
        scheduleReset(id)
        callbacksRef.current.onCopySuccess?.()
      },
      (error: unknown) => {
        if (!isCurrent()) return
        const normalized = normalizeCopyError(error)
        statusRef.current = 'error'
        setStatus('error')
        scheduleReset(id)
        callbacksRef.current.onCopyError?.(normalized)
      },
    )
  }, [clearResetTimer, onCopy, scheduleReset])

  const { label, announcement } = resolveCopyActionLabels(
    status,
    idleLabel,
    pendingLabel,
    successLabel,
    errorLabel,
  )

  return {
    status,
    label,
    announcement,
    isBusy: status === 'pending',
    isLocked: status === 'pending' || status === 'success',
    touched,
    trigger,
  }
}
