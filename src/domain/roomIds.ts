// The build script reads this list directly. Keep it independent of React
// and browser modules so Node can render the same rooms the site exposes.
export const PROJECT_ROOM_IDS = ['agents', 'operations', 'plotline'] as const
export type ProjectRoomId = (typeof PROJECT_ROOM_IDS)[number]

export const ROOM_IDS = ['about', ...PROJECT_ROOM_IDS, 'stack'] as const
export type RoomId = (typeof ROOM_IDS)[number]

export function getNextRoomId(id: RoomId): RoomId {
  const next = (ROOM_IDS.indexOf(id) + 1) % ROOM_IDS.length
  return ROOM_IDS[next]!
}
