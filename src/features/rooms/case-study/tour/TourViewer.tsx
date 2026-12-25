import type { CSSProperties } from 'react'
import { t, type Lang } from '@/domain'
import { useRoomDialog } from '../../useRoomDialog'
import type { ProductTour } from './types'
import { useTourCanvas } from './useTourCanvas'

export interface TourSelection {
  readonly index: number
  readonly zoomed: boolean
  readonly trigger: HTMLButtonElement
}

interface ViewerProps {
  readonly name: string
  readonly screens: ProductTour['screens']
  readonly selection: TourSelection
  readonly lang: Lang
  readonly onDismiss: () => void
}

export function TourViewer({ name, screens, selection, lang, onDismiss }: ViewerProps) {
  const zh = lang === 'zh'
  const dialog = useRoomDialog(selection.trigger, onDismiss)
  const { canvas, photo, index, slides, screen, zoomed, toggle, step, events } =
    useTourCanvas(screens, selection.index, selection.zoomed)

  return (
    <dialog
      {...dialog.props}
      className="tour-viewer"
      aria-label={name + (zh ? ' 产品导览' : ' product tour')}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          if (zoomed && event.target === canvas.current) return
          event.preventDefault()
          step(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <div className="tour-toolbar">
        <strong>{name}</strong>
        <span>{index + 1} / {screens.length}</span>
        <button
          className="dialog-action"
          type="button"
          aria-label={zh ? '放大截图' : 'Zoom screenshot'}
          aria-pressed={zoomed}
          onClick={() => toggle()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15l6 6M7 10h6" />
            {!zoomed && <path d="M10 7v6" />}
          </svg>
        </button>
        <button className="dialog-action" type="button" aria-label={zh ? '关闭导览' : 'Close tour'} onClick={dialog.close}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
        </button>
      </div>
      <button ref={canvas} type="button" className="tour-canvas" aria-pressed={zoomed} {...events}>
        <span className="tour-strip" style={{
          '--natural': screen.width + 'px', '--aspect': screen.width / screen.height,
        } as CSSProperties}>
          {slides.map(({ key, offset, item }) => (
            <span key={key} className="tour-slide" data-slot={offset} aria-hidden={offset !== 0}>
              <span ref={offset === 0 ? photo : null} className={offset === 0 ? 'tour-photo' : undefined}
                data-screen={item.id} style={{ '--ratio': item.width / item.height } as CSSProperties}>
                <img src={item.src} width={item.width} height={item.height}
                  alt={offset ? '' : t(item.alt, lang)} draggable={false} />
              </span>
            </span>
          ))}
        </span>
      </button>
      <div className="tour-notes">
        <div aria-live="polite" aria-atomic="true">
          <section key={screen.id}>
            <h2>{t(screen.title, lang)}</h2>
            <p>{t(screen.description, lang)}</p>
          </section>
        </div>
        <button className="dialog-action" type="button" aria-label={zh ? '上一张' : 'Previous screenshot'} onClick={() => step(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
        </button>
        <button className="dialog-action" type="button" aria-label={zh ? '下一张' : 'Next screenshot'} onClick={() => step(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7" /></svg>
        </button>
      </div>
    </dialog>
  )
}
