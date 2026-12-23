import { useCallback, useState } from 'react'

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false
  const previousFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.cssText = 'position:fixed;inset-block-start:0;opacity:0'
  document.body.append(textarea)
  textarea.select()
  try {
    return typeof document.execCommand === 'function'
      ? document.execCommand('copy')
      : false
  } catch {
    return false
  } finally {
    textarea.remove()
    previousFocus?.focus({ preventScroll: true })
  }
}

export async function copyText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // Fall through to legacy execCommand copy fallback when Clipboard API rejects
    }
  }

  if (!legacyCopy(text)) {
    throw new Error('Unable to copy text to clipboard')
  }
}

export interface UseClipboardCopyResult {
  readonly copyText: (text: string) => Promise<void>
  readonly lastError: Error | null
  readonly clearError: () => void
}

export function useClipboardCopy(): UseClipboardCopyResult {
  const [lastError, setLastError] = useState<Error | null>(null)

  const copy = useCallback(async (text: string) => {
    setLastError(null)
    try {
      await copyText(text)
    } catch (error) {
      const normalized =
        error instanceof Error ? error : new Error('Unable to copy text to clipboard')
      setLastError(normalized)
      throw normalized
    }
  }, [])

  const clearError = useCallback(() => {
    setLastError(null)
  }, [])

  return {
    copyText: copy,
    lastError,
    clearError,
  }
}
