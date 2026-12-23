import { useEffect, useRef, type RefObject } from 'react'
import type { FrameSchedulerHandle, GardenFrameInput } from '@/engine/types'
import type { ResolvedTheme } from '@/platform'
import { GardenRenderer } from './GardenRenderer'

export interface WiredGlassGardenProps {
  readonly theme: ResolvedTheme
  readonly docked: boolean
  readonly reducedMotion: boolean
  readonly inputRef: RefObject<GardenFrameInput>
  readonly scheduler: FrameSchedulerHandle
}

export function WiredGlassGarden(props: WiredGlassGardenProps) {
  const { theme, docked, reducedMotion, inputRef, scheduler } = props
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<GardenRenderer | null>(null)
  const initialModeRef = useRef({ isDark: theme === 'dark', docked, reducedMotion })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new GardenRenderer(canvas, {
      initialMode: initialModeRef.current,
      onNeedsFrame: () => scheduler.wake(),
    })
    if (!renderer.isSupported()) {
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

  return <canvas ref={canvasRef} className="wired-glass-canvas" aria-hidden="true" />
}
