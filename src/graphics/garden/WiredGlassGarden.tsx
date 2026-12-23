import { useEffect, useRef, type RefObject } from 'react'
import type { FrameSchedulerHandle, GardenFrameInput } from '@/engine/types'
import type { ResolvedTheme } from '@/platform'
import type { BasinHeadlineSpec } from './basinTextTexture'
import { GardenRenderer } from './GardenRenderer'

export interface WiredGlassGardenProps {
  readonly theme: ResolvedTheme
  readonly docked: boolean
  readonly reducedMotion: boolean
  readonly headline: BasinHeadlineSpec
  readonly inputRef: RefObject<GardenFrameInput>
  readonly scheduler: FrameSchedulerHandle
}

export function WiredGlassGarden(props: WiredGlassGardenProps) {
  const { theme, docked, reducedMotion, headline, inputRef, scheduler } = props
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<GardenRenderer | null>(null)
  const initialModeRef = useRef({ isDark: theme === 'dark', docked, reducedMotion })
  const initialHeadlineRef = useRef(headline)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new GardenRenderer(canvas, {
      initialMode: initialModeRef.current,
      initialHeadline: initialHeadlineRef.current,
      onNeedsFrame: () => scheduler.wake(),
      onWebGLStateChange: (active) => {
        canvas.dataset.webglActive = active ? 'true' : 'false'
      },
    })
    if (!renderer.isSupported()) {
      canvas.dataset.webglActive = 'false'
      renderer.dispose()
      return
    }
    rendererRef.current = renderer

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect()
      renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1)
      scheduler.wake()
    }
    const ro = new ResizeObserver(syncSize)
    ro.observe(canvas)
    syncSize()

    // Re-rasterize glass lettering once web fonts (Instrument Serif / Plus Jakarta Sans) finish loading
    let cancelled = false
    void document.fonts?.ready.then(() => {
      if (cancelled) return
      renderer.markFontsReady()
      scheduler.wake()
    })

    let dprMql: MediaQueryList | null = null
    const bindDpr = () => {
      dprMql?.removeEventListener('change', onDprChange)
      dprMql = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
      dprMql.addEventListener('change', onDprChange)
    }
    const onDprChange = () => {
      syncSize()
      bindDpr()
    }
    bindDpr()

    const unregister = scheduler.register({
      id: 'wired-glass-garden',
      phase: 'webgl',
      tick: (ctx) => renderer.stepAndRender(ctx, inputRef.current),
    })
    scheduler.wake()

    return () => {
      cancelled = true
      unregister()
      ro.disconnect()
      dprMql?.removeEventListener('change', onDprChange)
      renderer.dispose()
      rendererRef.current = null
    }
  }, [inputRef, scheduler])

  useEffect(() => {
    rendererRef.current?.setMode({ isDark: theme === 'dark', docked, reducedMotion })
    scheduler.wake()
  }, [theme, docked, reducedMotion, scheduler])

  useEffect(() => {
    rendererRef.current?.setHeadline(headline)
    scheduler.wake()
  }, [headline, scheduler])

  return <canvas ref={canvasRef} className="wired-glass-canvas" aria-hidden="true" />
}
