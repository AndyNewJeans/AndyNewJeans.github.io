import { GPUAllocationError } from './framebuffer'

interface ResourceOwner {
  keep<T extends { dispose(): void }>(value: T): T
  handle<T>(value: T | null, destroy: (value: T) => void, error: string): T
}

// Register each allocation immediately. Normal disposal and a partial build
// unwind exactly the same stack, in reverse creation order.
export function createResources<T extends object>(build: (owner: ResourceOwner) => T) {
  const cleanups: Array<() => void> = []
  function dispose() {
    while (cleanups.length) cleanups.pop()!()
  }
  try {
    const resources = build({
      keep(value) {
        cleanups.push(() => value.dispose())
        return value
      },
      handle(value, destroy, error) {
        if (value === null) throw new GPUAllocationError(error)
        cleanups.push(() => destroy(value))
        return value
      },
    })
    return { ...resources, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
