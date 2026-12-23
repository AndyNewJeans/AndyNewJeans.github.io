import {
  FAR_FOLIAGE_SEED,
  FOLIAGE_HEIGHT,
  FOLIAGE_WIDTH,
  NEAR_FOLIAGE_SEED,
  paintFoliageToContext,
} from './foliagePainter'

interface FoliageWorkerRequest {
  readonly type: 'bake'
}

export type FoliageWorkerResponse =
  | {
      readonly ok: true
      readonly far: ImageBitmap
      readonly near: ImageBitmap
    }
  | {
      readonly ok: false
      readonly error: string
    }

interface FoliageWorkerScope {
  onmessage: ((event: MessageEvent<FoliageWorkerRequest>) => void) | null
  postMessage(message: FoliageWorkerResponse, transfer?: Transferable[]): void
}

const workerScope = globalThis as unknown as FoliageWorkerScope

function bakeLayerBitmap(seed: number, nearFactor: number): ImageBitmap {
  const canvas = new OffscreenCanvas(FOLIAGE_WIDTH, FOLIAGE_HEIGHT)
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('OffscreenCanvas 2D context unavailable in foliage worker')
  }
  paintFoliageToContext(ctx, seed, nearFactor, true)
  return canvas.transferToImageBitmap()
}

workerScope.onmessage = (event) => {
  if (event.data?.type !== 'bake') return
  try {
    const far = bakeLayerBitmap(FAR_FOLIAGE_SEED, 0)
    const near = bakeLayerBitmap(NEAR_FOLIAGE_SEED, 1)
    workerScope.postMessage({ ok: true, far, near }, [far, near])
  } catch (error) {
    workerScope.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
