import { memo, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { t, type Lang, type RoomDef, type RoomId } from '@/domain'
import { AboutRoom } from './about/AboutRoom'
import { CaseStudyRoom } from './case-study/CaseStudyRoom'
import { StackRoom } from './stack/StackRoom'

interface RoomShellProps {
  readonly ref?: Ref<HTMLElement>
  readonly room: RoomDef
  readonly active: boolean
  readonly settled: boolean
  readonly lang: Lang
  readonly onSelectRoom: (room: RoomId) => void
}

// Keep each camera anchor in the DOM. Mount its contents on first entry and
// retain them across outgoing slides and later visits.
export const RoomShell = memo(function RoomShell({
  ref, room, active, settled, lang, onSelectRoom,
}: RoomShellProps) {
  const [visited, setVisited] = useState(active)
  if (active && !visited) setVisited(true)

  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (active && scroller.current) scroller.current.scrollTop = 0
  }, [active])

  const kind = room.kind === 'project' ? 'case' : room.kind
  return (
    <section
      ref={ref}
      inert={!active}
      className={`room side-${room.side} ${active ? 'active' : ''} ${settled ? 'settled' : ''}`}
      data-room-id={room.id}
      aria-hidden={!active}
      aria-label={t(room.label, lang)}
    >
      {visited && (
        <div ref={scroller} className="room-scroll">
          <div className={`room-content kind-${kind}`}>
            {room.kind === 'about' && <AboutRoom content={room.content} active={active} lang={lang} />}
            {room.kind === 'stack' && <StackRoom content={room.content} active={active} lang={lang} />}
            {room.kind === 'project' && (
              <CaseStudyRoom
                project={room}
                active={active}
                settled={settled}
                lang={lang}
                scrollerRef={scroller}
                onSelectRoom={onSelectRoom}
              />
            )}
          </div>
        </div>
      )}
    </section>
  )
})
