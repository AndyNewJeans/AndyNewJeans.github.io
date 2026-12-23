import {
  FAR_FOLIAGE_SEED,
  FOLIAGE_HEIGHT,
  FOLIAGE_WIDTH,
  NEAR_FOLIAGE_SEED,
  createFoliagePrng,
  paintFoliageToContext,
} from './foliagePainter'
import type { FoliageWorkerResponse } from './foliageWorker'

export {
  FAR_FOLIAGE_SEED,
  FOLIAGE_HEIGHT,
  FOLIAGE_WIDTH,
  NEAR_FOLIAGE_SEED,
  createFoliagePrng,
  paintFoliageToContext,
}

export type FoliageLayerSource = ImageBitmap | HTMLCanvasElement

export interface FoliageAtlas {
  readonly far: FoliageLayerSource
  readonly near: FoliageLayerSource
  readonly preFlipped: boolean
}

export interface FoliageAtlasLease {
  readonly promise: Promise<FoliageAtlas>
  release(): void
}

const STRICT_MODE_GRACE_MS = 1500

let cachedPromise: Promise<FoliageAtlas> | null = null
let resolvedAtlas: FoliageAtlas | null = null
let refCount = 0
let disposeTimer: ReturnType<typeof setTimeout> | null = null

export function shrinkTemporaryCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

function disposeAtlasResources(atlas: FoliageAtlas): void {
  const disposeLayer = (layer: FoliageLayerSource) => {
    if (typeof ImageBitmap !== 'undefined' && layer instanceof ImageBitmap) {
      layer.close()
    } else if (
      typeof HTMLCanvasElement !== 'undefined' &&
      layer instanceof HTMLCanvasElement
    ) {
      shrinkTemporaryCanvas(layer)
    }
  }
  disposeLayer(atlas.far)
  disposeLayer(atlas.near)
}

function supportsOffscreenWorker(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function'
  )
}

function bakeOnMainThread(): FoliageAtlas {
  const bakeCanvas = (seed: number, nearFactor: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas')
    canvas.width = FOLIAGE_WIDTH
    canvas.height = FOLIAGE_HEIGHT
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      shrinkTemporaryCanvas(canvas)
      throw new Error('Canvas2D context unavailable for foliage fallback')
    }
    paintFoliageToContext(ctx, seed, nearFactor, true)
    return canvas
  }

  return {
    far: bakeCanvas(FAR_FOLIAGE_SEED, 0),
    near: bakeCanvas(NEAR_FOLIAGE_SEED, 1),
    preFlipped: true,
  }
}

function bakeInWorker(): Promise<FoliageAtlas> {
  return new Promise<FoliageAtlas>((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./foliageWorker.ts', import.meta.url), {
        type: 'module',
      })
    } catch (error) {
      reject(error)
      return
    }

    const cleanup = () => {
      worker.onmessage = null
      worker.onerror = null
      worker.terminate()
    }

    worker.onmessage = (event: MessageEvent<FoliageWorkerResponse>) => {
      const data = event.data
      cleanup()
      if (data && data.ok) {
        resolve({
          far: data.far,
          near: data.near,
          preFlipped: true,
        })
      } else {
        reject(new Error(data?.error ?? 'Foliage worker bake failed'))
      }
    }

    worker.onerror = (event) => {
      cleanup()
      reject(new Error(event.message || 'Foliage worker execution error'))
    }

    worker.postMessage({ type: 'bake' })
  })
}

async function bakeFoliageAtlas(): Promise<FoliageAtlas> {
  if (supportsOffscreenWorker()) {
    try {
      return await bakeInWorker()
    } catch {
      // Fall back transparently to main-thread Canvas2D if Worker/OffscreenCanvas fails
    }
  }
  return bakeOnMainThread()
}

function scheduleCacheDisposal(): void {
  if (disposeTimer !== null) return
  disposeTimer = setTimeout(() => {
    disposeTimer = null
    if (refCount > 0) return
    if (resolvedAtlas) {
      disposeAtlasResources(resolvedAtlas)
      resolvedAtlas = null
    }
    cachedPromise = null
  }, STRICT_MODE_GRACE_MS)
}

/**
 * Acquires a ref-counted lease on the cached foliage atlas promise so React
 * StrictMode double-mounts bake only once, and backing bitmaps / temporary
 * canvases are explicitly freed once uploaded and released.
 */
export function acquireFoliageAtlas(): FoliageAtlasLease {
  if (disposeTimer !== null) {
    clearTimeout(disposeTimer)
    disposeTimer = null
  }

  refCount++

  if (!cachedPromise) {
    const activePromise = bakeFoliageAtlas()
      .then((atlas) => {
        if (cachedPromise !== activePromise) {
          disposeAtlasResources(atlas)
          return atlas
        }
        resolvedAtlas = atlas
        if (refCount === 0) {
          scheduleCacheDisposal()
        }
        return atlas
      })
      .catch((error) => {
        if (cachedPromise === activePromise) {
          cachedPromise = null
          resolvedAtlas = null
        }
        throw error
      })
    cachedPromise = activePromise
  }

  const promise = cachedPromise
  let released = false

  return {
    promise,
    release() {
      if (released) return
      released = true
      refCount = Math.max(0, refCount - 1)
      if (refCount === 0) {
        scheduleCacheDisposal()
      }
    },
  }
}

export function resetFoliageAtlasCache(): void {
  if (disposeTimer !== null) {
    clearTimeout(disposeTimer)
    disposeTimer = null
  }
  if (resolvedAtlas) {
    disposeAtlasResources(resolvedAtlas)
    resolvedAtlas = null
  }
  cachedPromise = null
  refCount = 0
}
