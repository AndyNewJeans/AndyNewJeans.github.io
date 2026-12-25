import { UI_COPY, getRoom, t, type Lang, type RoomId } from '@/domain'
import { RoomIcon } from '@/features/icons'

export interface CaseNextPlateProps {
  readonly nextRoomId: RoomId
  readonly lang: Lang
  readonly onSelectRoom: (room: RoomId) => void
}

export function CaseNextPlate({
  nextRoomId,
  lang,
  onSelectRoom,
}: CaseNextPlateProps) {
  const nextRoom = getRoom(nextRoomId)

  return (
    <div className="case-footer" data-rise="">
      <button
        type="button"
        className="case-next"
        onClick={() => onSelectRoom(nextRoomId)}
      >
        <span className="next-copy">
          <small>{t(UI_COPY.nextRoom, lang)}</small>
          <strong>{t(nextRoom.label, lang)}</strong>
        </span>
        <span className="next-icon-badge" aria-hidden="true">
          <RoomIcon id={nextRoomId} className="size-12" />
        </span>
        <span className="next-arrow-well" aria-hidden="true">
          <span className="next-arrow">→</span>
        </span>
      </button>
    </div>
  )
}
