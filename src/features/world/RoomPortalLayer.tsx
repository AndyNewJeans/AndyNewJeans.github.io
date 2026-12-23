import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { ROOM_IDS, ROOM_REGISTRY, t, type Lang, type RoomId } from '@/domain'
import type { RoomRenderProps } from './types'

export interface RoomPortalLayerProps {
  readonly activeRoom: RoomId | null
  readonly settledRoom: RoomId | null
  readonly lang: Lang
  readonly onSelectRoom: (room: RoomId) => void
  readonly setRoomRef: (id: RoomId, el: HTMLElement | null) => void
  readonly setHeadingRef: (id: RoomId, el: HTMLHeadingElement | null) => void
  readonly renderRoom: (props: RoomRenderProps) => ReactNode
}

export function RoomPortalLayer({
  activeRoom,
  settledRoom,
  lang,
  onSelectRoom,
  setRoomRef,
  setHeadingRef,
  renderRoom,
}: RoomPortalLayerProps) {
  const sectionRefs = useRef<Map<RoomId, HTMLElement | null>>(new Map())

  const headingCallbacks = useMemo(() => {
    const map = {} as Record<RoomId, (el: HTMLHeadingElement | null) => void>
    for (const id of ROOM_IDS) {
      map[id] = (el) => setHeadingRef(id, el)
    }
    return map
  }, [setHeadingRef])

  useEffect(() => {
    for (const id of ROOM_IDS) {
      const el = sectionRefs.current.get(id)
      if (el) {
        el.inert = activeRoom !== id
      }
    }
  }, [activeRoom])

  return (
    <>
      {ROOM_IDS.map((id) => {
        const roomMeta = ROOM_REGISTRY[id]
        const isActive = activeRoom === id
        const isSettled = settledRoom === id
        return (
          <section
            key={id}
            ref={(el) => {
              sectionRefs.current.set(id, el)
              setRoomRef(id, el)
            }}
            className={`room side-${roomMeta.side} ${isActive ? 'active' : ''} ${isSettled ? 'settled' : ''}`}
            data-room-id={id}
            aria-hidden={!isActive}
            aria-label={t(roomMeta.label, lang)}
          >
            {renderRoom({
              room: id,
              active: isActive,
              settled: isSettled,
              lang,
              headingRef: headingCallbacks[id],
              onSelectRoom,
            })}
          </section>
        )
      })}
    </>
  )
}
