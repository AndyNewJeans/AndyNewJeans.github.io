import { useLayoutEffect, useRef, useState } from 'react'
import { t, type Lang } from '@/domain'
import type { ProductTour } from './types'

interface ViewerProps {
  readonly name: string
  readonly screens: ProductTour['screens']
  readonly initialIndex: number
  readonly lang: Lang
  readonly onDismiss: () => void
}

export function TourViewer({ name, screens, initialIndex, lang, onDismiss }: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLButtonElement>(null)
  const [index, setIndex] = useState(initialIndex)
  const [zoom, setZoom] = useState<readonly [number, number] | null>(null)
  const screen = screens[index]!
  const zh = lang === 'zh'

  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  useLayoutEffect(() => {
    const frame = canvas.current
    if (!frame || !zoom) return
    frame.scrollLeft = frame.scrollWidth * zoom[0] / screen.width - frame.clientWidth / 2
    frame.scrollTop = frame.scrollHeight * zoom[1] / screen.height - frame.clientHeight / 2
  }, [zoom, screen])

  function step(delta: number) {
    setIndex(current => (current + delta + screens.length) % screens.length)
    setZoom(null)
  }

  return (
    <dialog
      ref={dialog}
      className="tour-viewer"
      closedby="any"
      aria-label={name + (zh ? ' 产品导览' : ' product tour')}
      onClose={event => {
        if (!event.currentTarget.open) onDismiss()
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') event.stopPropagation()
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          if (zoom && event.target === canvas.current) return
          event.preventDefault()
          step(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <div className="tour-toolbar">
        <strong>{name}</strong>
        <span>{index + 1} / {screens.length}</span>
        <button
          type="button"
          aria-label={zh ? '放大截图' : 'Zoom screenshot'}
          aria-pressed={!!zoom}
          onClick={() => setZoom(zoom ? null : screen.detail)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15l6 6M7 10h6" />
            {!zoom && <path d="M10 7v6" />}
          </svg>
        </button>
        <button type="button" aria-label={zh ? '关闭导览' : 'Close tour'} onClick={() => dialog.current?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
        </button>
      </div>
      <button
        ref={canvas}
        type="button"
        className="tour-canvas"
        aria-pressed={!!zoom}
        onClick={event => {
          if (zoom || !event.detail || !(event.target instanceof HTMLImageElement)) {
            setZoom(zoom ? null : screen.detail)
            return
          }
          const rect = event.target.getBoundingClientRect()
          setZoom([
            (event.clientX - rect.left) / rect.width * screen.width,
            (event.clientY - rect.top) / rect.height * screen.height,
          ])
        }}
      >
        <span className="tour-photo" data-screen={screen.id}>
          <img src={screen.src} width={screen.width} height={screen.height} alt={t(screen.alt, lang)} />
        </span>
      </button>
      <div className="tour-notes">
        <div aria-live="polite" aria-atomic="true">
          <h2>{t(screen.title, lang)}</h2>
          <p>{t(screen.description, lang)}</p>
        </div>
        <button type="button" aria-label={zh ? '上一张' : 'Previous screenshot'} onClick={() => step(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
        </button>
        <button type="button" aria-label={zh ? '下一张' : 'Next screenshot'} onClick={() => step(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7" /></svg>
        </button>
      </div>
    </dialog>
  )
}
