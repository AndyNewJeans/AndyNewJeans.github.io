import type { RoomId } from '@/domain'
import { FACE, Sculpture } from './mesh'

const ink = 0x211815
const jade = 0xb0db65
const mint = 0xb4e9aa
const honey = 0xffa511
const blue = 0x006ba2

function gecko(m: Sculpture) {
  // The toes spread in fans, each ending in a little suction pad.
  function foot(x: number, y: number, dir: number) {
    m.bead(jade, [x, y, 0], [3.5, 3.8, 2.6])
    for (let i = -2; i <= 2; i++) {
      const angle = dir + i * 0.64
      const length = 8.5 - Math.abs(i) * 1.25
      const dx = length * Math.cos(angle)
      const dy = length * Math.sin(angle)
      m.thread(jade, [
        [x, y, 0, 1.7],
        [x + dx * 0.56, y + dy * 0.56, 0, 1.15],
        [x + dx, y + dy, 0, 1.25],
      ])
      m.bead(0xc6e877, [x + dx, y + dy, 0], [2.15, 2.15, 1.7])
    }
  }
  m.thread(jade, [
    [3, -9, 3, 4],
    [-6, -18, 3, 4.2],
    [-1, -25, 1, 3],
    [0, -32, 0, 2.5],
  ])
  foot(0, -32, -1.45)
  m.thread(jade, [
    [15, -7, 3, 4],
    [22, 7, 3, 4.1],
    [29, 6, 2, 3],
    [35, 5, 0, 2.6],
  ])
  foot(35, 5, -0.23)
  m.thread(jade, [
    [-12, 9, 3, 5],
    [-25, 10, 3, 5.4],
    [-27, 1, 1, 3],
    [-33, -3, 0, 2.5],
  ])
  foot(-33, -3, -2.34)
  m.thread(jade, [
    [-7, 14, 4, 5],
    [5, 22, 4, 5.4],
    [1, 28, 1, 3],
    [0, 34, 0, 2.7],
  ])
  foot(0, 34, 1.37)
  m.joint = 'tail'
  m.thread(
    0xa8d661,
    [
      [-10, 10, 6, 8],
      [-20, 18, 5, 6.5],
      [-33, 23, 4, 4.8],
      [-39, 32, 3, 4],
      [-35, 41, 3, 3.6],
      [-24, 41, 3, 3],
      [-21, 34, 3, 2.5],
      [-26, 30, 3, 2],
      [-30, 33, 3, 1.65],
      [-28, 36, 3, 1.3],
      [-27, 36, 3, 0],
    ],
    0.48,
    0.85,
  )
  m.joint = 'head'
  m.thread(
    0xb7de78,
    [
      [-23, 20, 6, 0],
      [-16, 14, 7, 8],
      [-6, 5, 9, 11.5],
      [6, -5, 9, 10.5],
      [15, -10, 8, 9],
      [25, -15, 10, 12.7],
      [34, -19, 9, 11.9],
      [41, -21, 8, 7],
      [43, -22, 8, 0],
    ],
    0.34,
    0.86,
  )
  m.eye([28, -24.4, 18.9], [3, 3.26], [0.2, 0.58], 0.68)
  m.eye([33.5, -11.6, 18.8], [3.42, 3.55], [-0.32, -0.58], 0.68)
}

function bee(m: Sculpture) {
  m.thread(ink, [
    [-19, 24, 0, 4],
    [-27, 31, 0, 3],
    [-33, 36, 0, 0],
  ])
  m.bead(honey, [-10, 12, 3], [21, 28, 19], 0.79, 0.67, 1)
  m.bead(0xffd450, [12, -10, 4], [18, 17, 15], 0.55, 0.24, FACE)
  m.eye([12, -20.3, 16.8], [3.08, 3.48], [0.04, 0.66], 0.62)
  m.eye([22.8, -9.6, 16.45], [3.48, 3.78], [-0.64, -0.03], 0.62)
  for (const side of [0, 1]) {
    const x = side ? 33 : 15
    const y = side ? -28 : -40
    m.thread(0x703709, [
      [12 + side * 8, -21 + side * 4, 7, 1.7],
      [x - 4, y + 4, 9, 1.25],
      [x, y, 10, 1.4],
    ])
    m.bead(0x84420a, [x, y, 10], [3, 3, 3])
  }
  m.joint = 'left'
  m.bead(0xfff2c9, [-13, -21, 15], [10, 22, 5], -0.62, 0.88)
  m.joint = 'right'
  m.bead(0xffedb7, [-22, -5, 21], [22, 10.5, 5.5], -0.22, 0.88)
  m.joint = 'pollen'
  for (const [i, x] of [17, 27, 36].entries()) {
    m.bead(0xffcf47, [x, 22 - i * 6, 6], [2.3 - i * 0.35, 2.3 - i * 0.35, 2])
  }
}

function dragonfly(m: Sculpture) {
  for (const s of [-1, 1]) {
    m.joint = s < 0 ? 'left' : 'right'
    m.bead(0xafebee, [s * 24, -17, 2], [24, 7.5, 4], s * -0.55, 0.89)
    m.bead(0x89e3eb, [s * 24, -3, 3], [22.5, 7.6, 4.6], s * 0.14, 0.87)
  }
  m.joint = 'body'
  m.thread(
    0x0861aa,
    [
      [0, -7, 3, 4.8],
      [6, 6, 4, 4],
      [16, 17, 4, 3.3],
      [29, 31, 4, 2.9],
      [34, 35, 4, 2.7],
      [36, 36, 4, 0],
    ],
    0.46,
  )
  for (let i = 0; i < 4; i++)
    m.bead(0x118ec5, [10 + i * 6, 10.5 + i * 6.4, 4], [3.8 - i * 0.22, 4.8, 3.8], -0.74)
  m.bead(blue, [0, -5, 7], [8, 12, 8], -0.14)
  m.bead(0x41b5dc, [0, -16, 8], [10.4, 8.2, 7.4], 0, 0.4, FACE)
  for (const s of [-1, 1]) {
    m.eye([s * 5, -17.5, 14.6], [3.06, 3.4], [-s * 0.38, 0.14], s * 0.08)
    m.thread(0x094f8e, [
      [s * 3, 0, 9, 1.9],
      [s * 4 - 1, 5, 9, 1.45],
      [s * 4 - 4, 10 + s, 10, 1.55],
    ])
  }
  m.joint = 'mail'
  m.bead(0xfff1ce, [-7, 19, 8], [15.5, 10.5, 2], 0.24, 0, 4, 0.2)
  m.bead(0xd02c0c, [-7, 19, 11], [2.9, 2.9, 2.4])
}

function ladybird(m: Sculpture) {
  m.bead(0x251918, [2, 5, 0], [31, 36, 17], -0.78)
  m.bead(0x312827, [-19, -20, 3], [17, 14, 11], -0.76, 0.4, FACE)
  m.thread(ink, [
    [-27, -22, 1, 1.8],
    [-35, -22, 1, 1.1],
    [-41, -18, 1, 1],
  ])
  m.thread(ink, [
    [-20, -29, 1, 1.8],
    [-22, -36, 1, 1.1],
    [-20, -42, 1, 1],
  ])
  m.eye([-30.1, -18.4, 11.4], [2.6, 2.75], [0.58, 0], -0.68)
  m.eye([-18.5, -30.1, 11.7], [2.6, 2.75], [0, 0.55], -0.68)
  m.bead(ink, [-41, -18, 1], [2.6, 2.6, 2.6])
  m.bead(ink, [-20, -42, 1], [2.6, 2.6, 2.6])
  for (const s of [-1, 1]) {
    m.joint = s < 0 ? 'left' : 'right'
    m.bead(0xf82a0c, [4, 7, 6], [33, 37, 27], -0.78, 0.62, s < 0 ? 2 : 3)
  }
}

function frog(m: Sculpture) {
  m.bead(0x60b9c3, [0, 33, 0], [43, 10, 16], 0.02, 0.68, 0, 0.77)
  m.joint = 'middle'
  m.bead(0xe9a529, [1, 21, 1], [38, 9, 15], -0.09, 0.62, 0, 0.8)
  m.joint = 'top'
  m.bead(0x299d88, [-1, 9, 2], [34, 8.8, 14], 0.04, 0.61, 0, 0.82)
  m.joint = 'frog'
  m.bead(mint, [4, -13, 7], [26, 18, 13], 0.27, 0.26)
  m.bead(0x8bcd8a, [21, -9, 13], [11, 13, 9], -0.77, 0.28)
  m.bead(0xace69b, [19, -2, 16], [10, 4.2, 5], -0.25, 0.26)
  m.bead(0xe4f5be, [-13, -12, 8], [16, 10, 11], 0.08, 0.15)
  m.bead(mint, [-14, -19, 13], [19, 12, 11], -0.33, 0.18)
  m.bead(0xb8e9a3, [-12, -27, 17], [9, 9, 8], 0, 0.19, FACE)
  m.bead(0x4e8239, [-29, -19, 20], [0.85, 0.77, 0.7])
  m.thread(0x567347, [
    [-29, -14, 20, 0],
    [-23, -14, 23, 0.52],
    [-18, -15, 23, 0],
  ])
  m.thread(
    0xade79b,
    [
      [3, -16, 13, 0],
      [6, -11, 18, 5.3],
      [3, -5, 19, 4.2],
      [-1, 0, 19, 3],
      [-5, 1, 20, 0],
    ],
    0.2,
  )
  for (const x of [-8, -4, 0]) m.bead(mint, [x, 1, 20], [2, 3, 2], 0.55)
  m.eye([-13.5, -27.4, 25.05], [4.12, 3.8], [0.14, 0.04], -0.12)
}

const builders: Record<RoomId, (model: Sculpture) => void> = {
  about: gecko,
  'ai-rag': bee,
  'order-flow': dragonfly,
  analytics: ladybird,
  stack: frog,
}

export function sculpt(id: RoomId) {
  const model = new Sculpture()
  builders[id](model)
  return model.bake()
}
