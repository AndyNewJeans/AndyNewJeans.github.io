import { ROOM_LIST } from '@/domain'
import { RoomShell } from '@/features/rooms'
import { DockPeekCard } from './DockPeekCard'
import { GlassBasin } from './GlassBasin'
import type { WorldStageProps } from './types'
import { useWorld } from './useWorld'
import { useBasinInput } from './useBasinInput'

export function WorldStage(props: WorldStageProps) {
  const { activeRoom, onSelectRoom, lang } = props
  const { world, viewport, reducedMotion, settledRoom } = useWorld(activeRoom)
  const input = useBasinInput(world, viewport, activeRoom, onSelectRoom)

  return (
    <main ref={world.dom.viewport} className="studio-viewport">
      <div className="room-ambient-wash" aria-hidden="true" />
      <div ref={world.dom.world} className="world">
        <GlassBasin
          {...props}
          world={world}
          viewport={viewport}
          reducedMotion={reducedMotion}
          input={input}
        />
        {ROOM_LIST.map(room => (
          <RoomShell
            key={room.id}
            ref={world.dom.rooms[room.id].section}
            room={room}
            active={activeRoom === room.id}
            settled={settledRoom === room.id}
            lang={lang}
            onSelectRoom={onSelectRoom}
          />
        ))}
      </div>
      <DockPeekCard peek={input.peek} lang={lang} />
    </main>
  )
}
