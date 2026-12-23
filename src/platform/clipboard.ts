const CLIPBOARD_ERROR_MESSAGE = 'Unable to copy text to clipboard'

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false

  const previousFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.setAttribute('aria-hidden', 'true')
  textarea.tabIndex = -1
  textarea.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none'

  try {
    document.body.append(textarea)
    textarea.focus({ preventScroll: true })
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    return typeof document.execCommand === 'function'
      ? document.execCommand('copy')
      : false
  } catch {
    return false
  } finally {
    textarea.remove()
    if (previousFocus?.isConnected) {
      try {
        previousFocus.focus({ preventScroll: true })
      } catch {
        // Ignore focus restoration failures on unfocusable elements
      }
    }
  }
}

export async function copyText(text: string): Promise<void> {
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // Fall through to legacy execCommand copy fallback when Clipboard API rejects
    }
  }

  if (!legacyCopy(text)) {
    throw new Error(CLIPBOARD_ERROR_MESSAGE)
  }
}
