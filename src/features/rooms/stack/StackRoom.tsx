import { useEffect, useState, type CSSProperties } from 'react'
import {
  GITHUB_HANDLE,
  GITHUB_URL,
  STACK_CATEGORIES,
  STACK_COPY,
  SWITCH_KEYCAPS,
  getRoom,
  t,
  type KeycapId,
  type Lang,
  type RoomId,
  type StackCategoryId,
} from '@/domain'
import { GitHubIcon } from '@/features/specimens'
import { KeycapFilterEmblem } from './KeycapFilterEmblem'

export interface StackRoomProps {
  readonly active: boolean
  readonly lang: Lang
  readonly headingRef?: (el: HTMLHeadingElement | null) => void
  readonly onSelectRoom: (room: RoomId) => void
}

export function StackRoom({ active, lang, headingRef, onSelectRoom }: StackRoomProps) {
  const [selectedKeycap, setSelectedKeycap] = useState<KeycapId | null>(null)

  // Reset keycap filter cleanly after room exit fade
  useEffect(() => {
    if (active) return
    const timer = window.setTimeout(() => {
      setSelectedKeycap(null)
    }, 420)
    return () => window.clearTimeout(timer)
  }, [active])

  const highlightedCategories: readonly StackCategoryId[] = selectedKeycap
    ? (SWITCH_KEYCAPS.find((cap) => cap.id === selectedKeycap)?.categories ?? [])
    : []

  const handleToggleKeycap = (id: KeycapId) => {
    setSelectedKeycap((prev) => (prev === id ? null : id))
  }

  return (
    <div className="stack-spread">
      <aside
        className="stack-intro-col"
        data-reveal=""
        style={{ '--stagger': 0 } as CSSProperties}
      >
        <KeycapFilterEmblem
          lang={lang}
          keycaps={SWITCH_KEYCAPS}
          selectedKeycap={selectedKeycap}
          onToggleKeycap={handleToggleKeycap}
        />

        <div>
          <h1
            ref={headingRef}
            id={active ? 'room-heading' : undefined}
            className="display-title"
            tabIndex={active ? -1 : undefined}
          >
            {t(STACK_COPY.title, lang)}
          </h1>
          <p className="stack-line">{t(STACK_COPY.line, lang)}</p>
        </div>

        <a
          className="stack-gh-link"
          href={GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <GitHubIcon className="size-4" />
          <span>{GITHUB_HANDLE}</span>
          <span aria-hidden="true">↗</span>
        </a>
      </aside>

      <div className="stack-bento">
        {STACK_CATEGORIES.map((cat, idx) => {
          const isLit =
            highlightedCategories.length > 0 && highlightedCategories.includes(cat.id)
          const isDimmed = highlightedCategories.length > 0 && !isLit
          return (
            <article
              key={cat.id}
              data-category={cat.id}
              data-reveal=""
              style={{ '--stagger': Math.min(idx + 1, 4) } as CSSProperties}
              className={`studio-card stack-card ${idx < 3 ? 'stack-top' : 'stack-wide'} ${isLit ? 'is-highlighted' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
            >
              <h2 className="card-k">
                <span className={`k-dot d-${cat.dotTone}`} aria-hidden="true" />
                {t(cat.title, lang)}
              </h2>

              <ul className="tag-list" role="list">
                {cat.items.map((item) => (
                  <li key={item} className="studio-tag">
                    {item}
                  </li>
                ))}
              </ul>

              <div className="stack-used-in">
                <span className="stack-used-label">{t(STACK_COPY.usedIn, lang)}</span>
                <div className="stack-room-links">
                  {cat.relatedRooms.map((rid) => {
                    const targetRoom = getRoom(rid)
                    return (
                      <button
                        key={rid}
                        type="button"
                        className="stack-room-btn"
                        onClick={() => onSelectRoom(rid)}
                      >
                        {t(targetRoom.label, lang)} ↗
                      </button>
                    )
                  })}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
