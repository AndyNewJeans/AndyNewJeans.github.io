import { describe, expect, it } from 'vitest'
import {
  ABOUT_COPY,
  CASE_COPY,
  CASE_SECTIONS,
  CONTACT_EMAIL,
  CONTACT_EMAIL_URL,
  GITHUB_URL,
  PROJECT_ROOM_IDS,
  ROOM_IDS,
  ROOM_LIST,
  ROOM_REGISTRY,
  STACK_CATEGORIES,
  STACK_COPY,
  UI_COPY,
  getNextRoomId,
  getProjectRoom,
  getRoom,
  isRoomId,
  t,
  type AboutRoomDef,
  type BilingualText,
  type ProjectRoomDef,
  type ProjectRoomId,
  type RoomId,
  type StackRoomDef,
} from '@/domain'

describe('domain room registry & invariants', () => {
  it('derives canonical ROOM_IDS from single-source PROJECT_ROOM_IDS and enforces keyed ROOM_REGISTRY identity', () => {
    expect(PROJECT_ROOM_IDS).toEqual(['agents', 'operations', 'plotline'])
    expect(ROOM_IDS).toEqual(['about', ...PROJECT_ROOM_IDS, 'stack'])

    const registryKeys = Object.keys(ROOM_REGISTRY)
    expect(registryKeys).toHaveLength(ROOM_IDS.length)
    expect(new Set(registryKeys)).toEqual(new Set(ROOM_IDS))

    expect(ROOM_LIST.map((r) => r.id)).toEqual([...ROOM_IDS])

    for (const id of ROOM_IDS) {
      const registryEntry = ROOM_REGISTRY[id]
      const room = getRoom(id)
      expect(room).toBe(registryEntry)
      expect(registryEntry.id).toBe(id)
      expect(room.id).toBe(id)
      expect(room.label.en.length).toBeGreaterThan(0)
      expect(room.label.zh.length).toBeGreaterThan(0)
      expect(room.previewSub.en.length).toBeGreaterThan(0)
      expect(room.previewSub.zh.length).toBeGreaterThan(0)
      expect(room.accentHex).toMatch(/^#[0-9A-Fa-f]{6}$/)
    }
  })

  it('narrows getRoom(id) at compile time and runtime across all five rooms and both languages', () => {
    const aboutRoom: AboutRoomDef = getRoom('about')
    const stackRoom: StackRoomDef = getRoom('stack')
    const agentsRoom: ProjectRoomDef<'agents'> = getRoom('agents')
    const operationsRoom: ProjectRoomDef<'operations'> = getRoom('operations')
    const plotlineRoom: ProjectRoomDef<'plotline'> = getRoom('plotline')

    expect(aboutRoom.id).toBe('about')
    expect(aboutRoom.kind).toBe('about')
    expect(aboutRoom.side).toBe('top')
    expect(aboutRoom.content.bio.length).toBeGreaterThan(0)
    for (const lang of ['en', 'zh'] as const) {
      expect(t(aboutRoom.content.eyebrow, lang).trim().length).toBeGreaterThan(0)
      expect(t(aboutRoom.content.headline, lang).trim().length).toBeGreaterThan(0)
      expect(t(aboutRoom.content.role, lang).trim().length).toBeGreaterThan(0)
      for (const paragraph of aboutRoom.content.bio) {
        expect(t(paragraph, lang).trim().length).toBeGreaterThan(0)
      }
    }

    expect(stackRoom.id).toBe('stack')
    expect(stackRoom.kind).toBe('stack')
    expect(stackRoom.side).toBe('bottom')
    expect(stackRoom.content.categories).toHaveLength(5)
    for (const lang of ['en', 'zh'] as const) {
      expect(t(stackRoom.content.title, lang).trim().length).toBeGreaterThan(0)
      expect(t(stackRoom.content.line, lang).trim().length).toBeGreaterThan(0)
      for (const cat of stackRoom.content.categories) {
        expect(t(cat.title, lang).trim().length).toBeGreaterThan(0)
      }
    }

    const projectRooms: readonly [
      ProjectRoomDef<'agents'>,
      ProjectRoomDef<'operations'>,
      ProjectRoomDef<'plotline'>,
    ] = [agentsRoom, operationsRoom, plotlineRoom]

    for (const project of projectRooms) {
      expect(project.kind).toBe('project')
      if (project.id !== 'plotline') {
        expect(project.content.built.length).toBeGreaterThan(0)
        expect(project.content.craft.length).toBeGreaterThan(0)
      }
      expect(project.content.stack.length).toBeGreaterThan(0)
      for (const lang of ['en', 'zh'] as const) {
        expect(t(project.content.tagline, lang).trim().length).toBeGreaterThan(0)
        expect(t(project.content.thesis, lang).trim().length).toBeGreaterThan(0)
        expect(t(project.content.role, lang).trim().length).toBeGreaterThan(0)
        if (project.id === 'plotline') {
          expect(t(project.label, lang)).toBe('Plotline')
          continue
        }
        expect(t(project.content.titleLead, lang).trim().length).toBeGreaterThan(0)
        expect(t(project.content.titleAccent, lang).trim().length).toBeGreaterThan(0)
        expect(t(project.content.problem, lang).trim().length).toBeGreaterThan(0)
        expect(t(project.content.solution, lang).trim().length).toBeGreaterThan(0)
        for (const item of [...project.content.built, ...project.content.craft]) {
          expect(t(item.lead, lang).trim().length).toBeGreaterThan(0)
          expect(t(item.rest, lang).trim().length).toBeGreaterThan(0)
        }
      }
    }
  })

  it('validates room IDs and discriminates project rooms accurately', () => {
    for (const id of ROOM_IDS) {
      expect(isRoomId(id)).toBe(true)
    }
    expect(isRoomId('home')).toBe(false)
    expect(isRoomId('stage-nav')).toBe(false)
    expect(isRoomId('')).toBe(false)
    expect(isRoomId('__proto__')).toBe(false)

    expect(getProjectRoom('about')).toBeUndefined()
    expect(getProjectRoom('stack')).toBeUndefined()

    const projectIds: readonly ProjectRoomId[] = PROJECT_ROOM_IDS
    for (const id of projectIds) {
      const roomId: RoomId = id
      const project = getProjectRoom(roomId)
      expect(project).toBeDefined()
      expect(project?.id).toBe(id)
      expect(project?.kind).toBe('project')
      expect(project).toBe(getRoom(id))
      expect(project?.content.stack.length).toBeGreaterThan(0)
    }
  })

  it('cycles getNextRoomId cleanly across ROOM_IDS and wraps around', () => {
    expect(getNextRoomId('about')).toBe('agents')
    expect(getNextRoomId('agents')).toBe('operations')
    expect(getNextRoomId('operations')).toBe('plotline')
    expect(getNextRoomId('plotline')).toBe('stack')
    expect(getNextRoomId('stack')).toBe('about')
  })

  it('preserves drift seeds and square creature proportions', () => {
    expect(ROOM_REGISTRY.about.toy.driftPhase).toBeCloseTo(0.3, 10)
    expect(ROOM_REGISTRY.about.toy.driftSpeed).toBeCloseTo(0.56, 10)

    expect(ROOM_REGISTRY.stack.toy.driftPhase).toBeCloseTo(1.45, 10)
    expect(ROOM_REGISTRY.stack.toy.driftSpeed).toBeCloseTo(0.7, 10)

    expect(ROOM_REGISTRY['agents'].toy.driftPhase).toBeCloseTo(2.6, 10)
    expect(ROOM_REGISTRY['agents'].toy.driftSpeed).toBeCloseTo(0.84, 10)

    expect(ROOM_REGISTRY['operations'].toy.driftPhase).toBeCloseTo(3.75, 10)
    expect(ROOM_REGISTRY['operations'].toy.driftSpeed).toBeCloseTo(0.56, 10)

    expect(ROOM_REGISTRY.plotline.toy.driftPhase).toBeCloseTo(4.9, 10)
    expect(ROOM_REGISTRY.plotline.toy.driftSpeed).toBeCloseTo(0.7, 10)

    for (const room of ROOM_LIST) {
      for (const shape of [room.toy.wideShape, room.toy.compactShape]) {
        expect(shape.w).toBe(shape.h)
        expect(shape.w).toBeGreaterThanOrEqual(44)
      }
    }
  })
})

describe('domain stack categories', () => {
  it('has five distinct categories with tools and bilingual titles', () => {
    expect(STACK_CATEGORIES.map((cat) => cat.id)).toEqual([
      'frontend',
      'backend',
      'data',
      'ai',
      'delivery',
    ])
    for (const cat of STACK_CATEGORIES) {
      expect(cat.title.en).toBeTruthy()
      expect(cat.title.zh).toBeTruthy()
      expect(cat.items.length).toBeGreaterThan(0)
      expect(new Set(cat.items).size).toBe(cat.items.length)
    }
  })
})

describe('domain bilingual copy & t() helper', () => {
  it('selects the requested language verbatim', () => {
    const sample: BilingualText = { en: 'Hello', zh: '你好' }
    expect(t(sample, 'en')).toBe('Hello')
    expect(t(sample, 'zh')).toBe('你好')
    expect(GITHUB_URL).toBe('https://github.com/AndyNewJeans')
    expect(CONTACT_EMAIL).toBe('andy.chianghotin@gmail.com')
    expect(CONTACT_EMAIL_URL).toBe('mailto:andy.chianghotin@gmail.com')
  })

  it('populates non-empty en and zh strings across all copy dictionaries', () => {
    const groups: Array<Record<string, BilingualText>> = [
      UI_COPY,
      ABOUT_COPY,
      STACK_COPY,
      CASE_COPY,
    ]
    for (const group of groups) {
      for (const value of Object.values(group)) {
        expect(t(value, 'en').trim().length).toBeGreaterThan(0)
        expect(t(value, 'zh').trim().length).toBeGreaterThan(0)
      }
    }

    expect(CASE_SECTIONS.map((s) => s.id)).toEqual([
      'overview',
      'problem',
      'details',
    ])
    for (const section of CASE_SECTIONS) {
      expect(t(section.label, 'en').length).toBeGreaterThan(0)
      expect(t(section.label, 'zh').length).toBeGreaterThan(0)
    }
  })
})
