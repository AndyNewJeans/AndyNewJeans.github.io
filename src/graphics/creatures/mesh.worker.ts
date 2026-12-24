import type { RoomId } from '@/domain'
import { sculpt } from './models'

export type CreatureMesh = ReturnType<typeof sculpt> & { id: RoomId }

self.onmessage = ({ data }: MessageEvent<RoomId[]>) => {
  for (const id of data) {
    const mesh = sculpt(id)
    self.postMessage({ id, ...mesh }, { transfer: [mesh.vertices.buffer, mesh.indices.buffer] })
  }
}
