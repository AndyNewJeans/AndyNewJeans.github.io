import { useEffect, useRef, type RefObject } from 'react'
import type { FrameSchedulerHandle, PaneFrameInput } from '@/engine/types'
import type { ResolvedTheme } from '@/platform'
import type { BasinHeadlineSpec } from './basinTextTexture'
import { PaneRenderer } from './PaneRenderer'

export interface GlassPaneProps {
  readonly theme: ResolvedTheme
  readonly docked: boolean
  readonly reducedMotion: boolean
  readonly compact: boolean
  readonly basinRadius: number
  readonly headline: BasinHeadlineSpec
  readonly inputRef: RefObject<PaneFrameInput>
  readonly scheduler: FrameSchedulerHandle
}

export function GlassPane(props: GlassPaneProps) {
  const {
    theme,
    docked,
    reducedMotion,
    compact,
    basinRadius,
    headline,
    inputRef,
    scheduler,
  } = props
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<PaneRenderer | null>(null)
  const initialModeRef = useRef({
    isDark: theme === 'dark',
    docked,
    reducedMotion,
    compact,
    basinRadius,
  })
  const initialHeadlineRef = useRef(headline)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.dataset.webglActive = 'false'
    const renderer = new PaneRenderer(canvas, {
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
      if (!renderer.isSupported()) return
      const rect = canvas.getBoundingClientRect()
      renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1)
      if (renderer.isSupported()) {
        scheduler.wake()
      }
    }
    const ro = new ResizeObserver(syncSize)
    ro.observe(canvas)
    syncSize()

    if (!renderer.isSupported()) {
      ro.disconnect()
      renderer.dispose()
      rendererRef.current = null
      return
    }

    // Re-rasterize glass lettering once the app fonts finish loading
    let cancelled = false
    void document.fonts?.ready.then(() => {
      if (cancelled || !renderer.isSupported()) return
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
      id: 'glass-pane',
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
    const renderer = rendererRef.current
    if (!renderer || !renderer.isSupported()) return
    renderer.setMode({
      isDark: theme === 'dark',
      docked,
      reducedMotion,
      compact,
      basinRadius,
    })
    scheduler.wake()
  }, [theme, docked, reducedMotion, compact, basinRadius, scheduler])

  useEffect(() => {
    const renderer = rendererRef.current
    if (!renderer || !renderer.isSupported()) return
    renderer.setHeadline(headline)
    scheduler.wake()
  }, [headline, scheduler])

  return <canvas ref={canvasRef} className="glass-pane-canvas" aria-hidden="true" />
}
