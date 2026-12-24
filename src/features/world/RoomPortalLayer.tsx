import { memo, useCallback, useState, type ReactNode } from 'react'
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

interface RoomSlotProps extends Omit<RoomPortalLayerProps, 'activeRoom' | 'settledRoom'> {
  id: RoomId
  active: boolean
  settled: boolean
}

// The camera needs all five anchors at startup. Mount the room contents on
// first visit and keep them through outgoing slides and subsequent visits.
const RoomSlot = memo(function RoomSlot({
  id,
  active,
  settled,
  lang,
  onSelectRoom,
  setRoomRef,
  setHeadingRef,
  renderRoom,
}: RoomSlotProps) {
  const [visited, setVisited] = useState(active)
  if (active && !visited) setVisited(true)
  const roomRef = useCallback((el: HTMLElement | null) => setRoomRef(id, el), [id, setRoomRef])
  const headingRef = useCallback(
    (el: HTMLHeadingElement | null) => setHeadingRef(id, el),
    [id, setHeadingRef],
  )
  const room = ROOM_REGISTRY[id]
  return (
    <section
      ref={roomRef}
      inert={!active}
      className={`room side-${room.side} ${active ? 'active' : ''} ${settled ? 'settled' : ''}`}
      data-room-id={id}
      aria-hidden={!active}
      aria-label={t(room.label, lang)}
    >
      {visited && renderRoom({ room: id, active, settled, lang, headingRef, onSelectRoom })}
    </section>
  )
})

export function RoomPortalLayer({ activeRoom, settledRoom, ...props }: RoomPortalLayerProps) {
  return ROOM_IDS.map((id) => (
    <RoomSlot key={id} id={id} active={activeRoom === id} settled={settledRoom === id} {...props} />
  ))
}
