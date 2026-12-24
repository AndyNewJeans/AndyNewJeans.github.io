export type Lang = 'en' | 'zh'

export interface BilingualText {
  readonly en: string
  readonly zh: string
}

export type RoomSide = 'top' | 'bottom' | 'left' | 'right'

export type StackCategoryId = 'frontend' | 'backend' | 'data' | 'ai' | 'delivery'

export interface ToyShape {
  readonly w: number
  readonly h: number
  readonly radius: number
}

export interface ToySpec {
  readonly wideShape: ToyShape
  readonly compactShape: ToyShape
  readonly wideAnchor: readonly [number, number]
  readonly compactAnchor: readonly [number, number]
  readonly driftPhase: number
  readonly driftSpeed: number
}

export interface ProjectHighlight {
  readonly lead: BilingualText
  readonly rest: BilingualText
}

export interface ProjectSummary {
  readonly tagline: BilingualText
  readonly thesis: BilingualText
  readonly role: BilingualText
  readonly stack: readonly string[]
}

export interface ProjectContent extends ProjectSummary {
  readonly titleLead: BilingualText
  readonly titleAccent: BilingualText
  readonly problem: BilingualText
  readonly solution: BilingualText
  readonly built: readonly ProjectHighlight[]
  readonly craft: readonly ProjectHighlight[]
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

export type CaseSectionId =
  | 'overview'
  | 'problem'
  | 'details'
  | 'explore'
  | 'builder'
  | 'models'
  | 'alerts'

export interface CaseSectionSpec {
  readonly id: CaseSectionId
  readonly label: BilingualText
}
