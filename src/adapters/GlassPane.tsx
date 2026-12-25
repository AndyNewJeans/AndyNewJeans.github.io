import { useEffect, useEffectEvent, useMemo, useRef } from 'react'
import type { FrameScheduler, PaneFrameInput } from '@/engine'
import type { ResolvedTheme } from '@/platform'
import { PaneRenderer, type BasinHeadlineSpec } from '@/graphics/pane'

interface GlassPaneProps {
  readonly theme: ResolvedTheme
  readonly docked: boolean
  readonly reducedMotion: boolean
  readonly compact: boolean
  readonly basinRadius: number
  readonly headline: BasinHeadlineSpec
  readonly input: PaneFrameInput
  readonly scheduler: Pick<FrameScheduler, 'register' | 'wake'>
}

// Zoom or moving between displays can change pixel density without a CSS resize.
function observeCanvas(canvas: HTMLCanvasElement, resize: () => void) {
  const observer = new ResizeObserver(resize)
  let density: MediaQueryList
  function watchDensity() {
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
    density.addEventListener('change', densityChanged, { once: true })
  }
  function densityChanged() {
    watchDensity()
    resize()
  }
  observer.observe(canvas)
  watchDensity()
  return () => {
    observer.disconnect()
    density.removeEventListener('change', densityChanged)
  }
}

export function GlassPane({
  theme, docked, reducedMotion, compact, basinRadius, headline, input, scheduler,
}: GlassPaneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<PaneRenderer | null>(null)
  const mode = useMemo(
    () => ({ isDark: theme === 'dark', docked, reducedMotion, compact, basinRadius }),
    [theme, docked, reducedMotion, compact, basinRadius],
  )
  const initialSettings = useEffectEvent(() => ({ initialMode: mode, initialHeadline: headline }))

  useEffect(() => {
    const canvas = canvasRef.current!
    canvas.dataset.webglActive = 'false'
    const renderer = new PaneRenderer(canvas, {
      ...initialSettings(),
      onNeedsFrame: () => scheduler.wake('webgl'),
      onWebGLStateChange: active => { canvas.dataset.webglActive = String(active) },
    })
    if (!renderer.isSupported()) return
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      renderer.resize(width, height, window.devicePixelRatio || 1)
      if (renderer.isSupported()) scheduler.wake('webgl')
    }
    resize()
    if (!renderer.isSupported()) return
    rendererRef.current = renderer
    const disconnect = observeCanvas(canvas, resize)
    void document.fonts?.ready.then(() => {
      if (!renderer.isSupported()) return
      renderer.markFontsReady()
      scheduler.wake('webgl')
    })
    const unregister = scheduler.register('webgl', frame => renderer.stepAndRender(frame, input))

    return () => {
      unregister()
      disconnect()
      renderer.dispose()
      rendererRef.current = null
    }
  }, [input, scheduler])

  useEffect(() => {
    const renderer = rendererRef.current
    if (!renderer?.isSupported()) return
    renderer.setMode(mode)
    renderer.setHeadline(headline)
    scheduler.wake('webgl')
  }, [mode, headline, scheduler])

  return <canvas ref={canvasRef} className="glass-pane-canvas" aria-hidden="true" />
}
