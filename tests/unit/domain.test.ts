import { describe, expect, it } from 'vitest'
import {
  ABOUT_COPY,
  CASE_COPY,
  CASE_SECTIONS,
  CONTACT_EMAIL,
  CONTACT_EMAIL_URL,
  GITHUB_URL,
  ROOM_IDS,
  ROOM_LIST,
  ROOM_REGISTRY,
  STACK_CATEGORIES,
  STACK_COPY,
  SWITCH_KEYCAPS,
  UI_COPY,
  getNextRoomId,
  getProjectRoom,
  getRoom,
  isRoomId,
  t,
  type BilingualText,
  type RoomId,
} from '@/domain'

describe('domain room registry & invariants', () => {
  it('maintains canonical ROOM_IDS order and exhaustive ROOM_REGISTRY', () => {
    expect(ROOM_IDS).toEqual([
      'about',
      'ai-rag',
      'order-flow',
      'analytics',
      'stack',
    ])

    const registryKeys = Object.keys(ROOM_REGISTRY)
    expect(registryKeys).toHaveLength(ROOM_IDS.length)
    expect(new Set(registryKeys)).toEqual(new Set(ROOM_IDS))

    expect(ROOM_LIST.map((r) => r.id)).toEqual([...ROOM_IDS])

    for (const id of ROOM_IDS) {
      const room = getRoom(id)
      expect(room.id).toBe(id)
      expect(room.label.en.length).toBeGreaterThan(0)
      expect(room.label.zh.length).toBeGreaterThan(0)
      expect(room.previewSub.en.length).toBeGreaterThan(0)
      expect(room.previewSub.zh.length).toBeGreaterThan(0)
      expect(room.accentHex).toMatch(/^#[0-9A-Fa-f]{6}$/)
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

    const projectIds: RoomId[] = ['ai-rag', 'order-flow', 'analytics']
    for (const id of projectIds) {
      const project = getProjectRoom(id)
      expect(project).toBeDefined()
      expect(project?.kind).toBe('project')
      expect(project?.content.built.length).toBeGreaterThan(0)
      expect(project?.content.craft.length).toBeGreaterThan(0)
      expect(project?.content.stack.length).toBeGreaterThan(0)
    }
  })

  it('cycles getNextRoomId cleanly across ROOM_IDS and wraps around', () => {
    expect(getNextRoomId('about')).toBe('ai-rag')
    expect(getNextRoomId('ai-rag')).toBe('order-flow')
    expect(getNextRoomId('order-flow')).toBe('analytics')
    expect(getNextRoomId('analytics')).toBe('stack')
    expect(getNextRoomId('stack')).toBe('about')
  })

  it('preserves exact drift seeds, optics presets, and ai-rag clarityAura', () => {
    expect(ROOM_REGISTRY.about.toy.driftPhase).toBeCloseTo(0.3, 10)
    expect(ROOM_REGISTRY.about.toy.driftSpeed).toBeCloseTo(0.56, 10)
    expect(ROOM_REGISTRY.about.toy.opticsPreset).toBe('dome')
    expect(ROOM_REGISTRY.about.toy.isDome).toBe(true)

    expect(ROOM_REGISTRY.stack.toy.driftPhase).toBeCloseTo(1.45, 10)
    expect(ROOM_REGISTRY.stack.toy.driftSpeed).toBeCloseTo(0.7, 10)
    expect(ROOM_REGISTRY.stack.toy.opticsPreset).toBe('block')

    expect(ROOM_REGISTRY['ai-rag'].toy.driftPhase).toBeCloseTo(2.6, 10)
    expect(ROOM_REGISTRY['ai-rag'].toy.driftSpeed).toBeCloseTo(0.84, 10)
    expect(ROOM_REGISTRY['ai-rag'].toy.opticsPreset).toBe('loupe')
    expect(ROOM_REGISTRY['ai-rag'].toy.hasLoupeLug).toBe(true)
    expect(ROOM_REGISTRY['ai-rag'].toy.clarityAura).toEqual({
      idleAlpha: 0.26,
      scale: 0.92,
    })

    expect(ROOM_REGISTRY['order-flow'].toy.driftPhase).toBeCloseTo(3.75, 10)
    expect(ROOM_REGISTRY['order-flow'].toy.driftSpeed).toBeCloseTo(0.56, 10)
    expect(ROOM_REGISTRY['order-flow'].toy.opticsPreset).toBe('paperweight')

    expect(ROOM_REGISTRY.analytics.toy.driftPhase).toBeCloseTo(4.9, 10)
    expect(ROOM_REGISTRY.analytics.toy.driftSpeed).toBeCloseTo(0.7, 10)
    expect(ROOM_REGISTRY.analytics.toy.opticsPreset).toBe('block')

    for (const room of ROOM_LIST) {
      if (room.id !== 'ai-rag') {
        expect(room.toy.clarityAura).toBeUndefined()
        expect(room.toy.hasLoupeLug).toBe(false)
      }
    }
  })
})

describe('domain stack categories & keycap referential integrity', () => {
  it('ensures every SWITCH_KEYCAPS category exists in STACK_CATEGORIES (including delivery)', () => {
    const categoryIds = new Set(STACK_CATEGORIES.map((c) => c.id))
    expect(STACK_CATEGORIES).toHaveLength(5)
    expect(STACK_CATEGORIES[4].id).toBe('delivery')

    for (const keycap of SWITCH_KEYCAPS) {
      expect(keycap.categories.length).toBeGreaterThan(0)
      for (const catId of keycap.categories) {
        expect(categoryIds.has(catId)).toBe(true)
      }
    }

    const aiKeycap = SWITCH_KEYCAPS.find((k) => k.id === 'ai')
    expect(aiKeycap?.categories).toEqual(['ai', 'delivery'])
  })

  it('ensures every relatedRoom in STACK_CATEGORIES is a valid project room', () => {
    for (const cat of STACK_CATEGORIES) {
      for (const roomId of cat.relatedRooms) {
        expect(getProjectRoom(roomId)).toBeDefined()
      }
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
