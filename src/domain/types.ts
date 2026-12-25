export type Lang = 'en' | 'zh'

export interface BilingualText {
  readonly en: string
  readonly zh: string
}

export type RoomSide = 'top' | 'bottom' | 'left' | 'right'

export type StackCategoryId = 'frontend' | 'backend' | 'data' | 'ai' | 'delivery'

export interface CharmAnchors {
  readonly wide: readonly [number, number]
  readonly portrait: readonly [number, number]
}

export interface ProjectSummary {
  readonly tagline: BilingualText
  readonly thesis: BilingualText
  readonly role: BilingualText
  readonly stack: readonly string[]
}

export interface AboutContent {
  readonly eyebrow: BilingualText
  readonly headline: BilingualText
  readonly role: BilingualText
  readonly bio: readonly BilingualText[]
}

export interface StackCategory {
  readonly id: StackCategoryId
  readonly title: BilingualText
  readonly items: readonly string[]
}

export interface StackContent {
  readonly title: BilingualText
  readonly line: BilingualText
  readonly categories: readonly StackCategory[]
}
