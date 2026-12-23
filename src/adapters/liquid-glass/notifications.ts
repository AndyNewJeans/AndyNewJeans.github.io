let notificationsActivated = false
const activationListeners = new Set<() => void>()

export function subscribeNotifications(listener: () => void): () => void {
  activationListeners.add(listener)
  return () => {
    activationListeners.delete(listener)
  }
}

export function getNotificationsActivated(): boolean {
  return notificationsActivated
}

export function activateNotifications(): void {
  if (notificationsActivated) return
  notificationsActivated = true
  for (const listener of activationListeners) {
    listener()
  }
}

export async function notifySuccess(
  title: string,
  description?: string,
): Promise<void> {
  activateNotifications()
  const { toast } = await import('@/components/liquid-glass/glass-toast')
  toast.success(title, description ? { description } : undefined)
}

export async function notifyError(
  title: string,
  description?: string,
): Promise<void> {
  activateNotifications()
  const { toast } = await import('@/components/liquid-glass/glass-toast')
  toast.error(title, description ? { description } : undefined)
}
