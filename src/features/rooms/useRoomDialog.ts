import { useLayoutEffect, useRef, type ComponentPropsWithRef } from 'react'
import './dialog.css'

// The trigger identifies the open dialog and the place to return to. Route
// changes tear it down immediately, without moving focus back to an old room.
export function useRoomDialog(trigger: HTMLButtonElement | null, onDismiss: () => void) {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!trigger || !dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [trigger])

  function close() {
    const dialog = ref.current
    if (!dialog?.open || dialog.hasAttribute('data-closing')) return
    dialog.setAttribute('data-closing', '')

    function finish() {
      if (!dialog?.open || !dialog.isConnected) return
      dialog.close()
      // Mouse clicks in Safari can leave focus on the previous button.
      trigger?.focus({ preventScroll: true })
      trigger?.scrollIntoView?.({ block: 'nearest' })
      onDismiss()
    }

    // Keep native focus containment until the transition ends. With reduced
    // motion there is no exit animation and dismissal is synchronous.
    const exit = dialog.getAnimations?.()[0]
    if (exit) void exit.finished.then(finish, finish)
    else finish()
  }

  const dialogProps: ComponentPropsWithRef<'dialog'> = {
    ref,
    closedby: 'any',
    onKeyDownCapture(event) {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      event.preventDefault()
      close()
    },
    onCancel(event) {
      event.preventDefault()
      close()
    },
    onClose(event) {
      if (!event.currentTarget.open && !event.currentTarget.hasAttribute('data-closing')) onDismiss()
    },
  }

  return { props: dialogProps, close }
}
