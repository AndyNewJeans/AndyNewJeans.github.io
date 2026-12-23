export type Lang = 'en' | 'zh'

export interface BilingualText {
  readonly en: string
  readonly zh: string
}

export type RoomId = 'about' | 'ai-rag' | 'order-flow' | 'analytics' | 'stack'
export type ProjectRoomId = 'ai-rag' | 'order-flow' | 'analytics'
export type RoomSide = 'top' | 'bottom' | 'left' | 'right'
export type RoomKind = 'about' | 'stack' | 'project'

export type StackCategoryId = 'frontend' | 'backend' | 'data' | 'ai' | 'delivery'
export type StackDotTone = 'steel' | 'jade' | 'brass' | 'terracotta'

export type ToyOpticsPresetId = 'loupe' | 'dome' | 'paperweight' | 'block'

export interface ToyShape {
  readonly w: number
  readonly h: number
  readonly radius: number
}

export interface ClarityAuraSpec {
  readonly idleAlpha: number
  readonly scale: number
}

export interface ToySpec {
  readonly wideShape: ToyShape
  readonly compactShape: ToyShape
  readonly wideAnchor: readonly [number, number]
  readonly compactAnchor: readonly [number, number]
  readonly driftPhase: number
  readonly driftSpeed: number
  readonly opticsPreset: ToyOpticsPresetId
  readonly blur: number
  readonly tint: {
    readonly light: number
    readonly dark: number
  }
  readonly isDome: boolean
  readonly hasLoupeLug: boolean
  readonly clarityAura?: ClarityAuraSpec
}

export type KeycapId = 'ts' | 'ui' | 'api' | 'ai'
export type KeycapToyTone = 'ivory' | 'sage' | 'slate' | 'terracotta'
export type KeycapEmblemTone = 't-porcelain' | 't-celadon' | 't-slate' | 't-terracotta'

export interface KeycapSpec {
  readonly id: KeycapId
  readonly label: string
  readonly toyTone: KeycapToyTone
  readonly emblemTone: KeycapEmblemTone
  readonly categories: readonly StackCategoryId[]
}

export interface ProjectHighlight {
  readonly lead: BilingualText
  readonly rest: BilingualText
}

export interface ProjectContent {
  readonly titleLead: BilingualText
  readonly titleAccent: BilingualText
  readonly tagline: BilingualText
  readonly thesis: BilingualText
  readonly role: BilingualText
  readonly problem: BilingualText
  readonly solution: BilingualText
  readonly built: readonly ProjectHighlight[]
  readonly craft: readonly ProjectHighlight[]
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
  readonly dotTone: StackDotTone
  readonly relatedRooms: readonly ProjectRoomId[]
  readonly items: readonly string[]
}

export interface StackContent {
  readonly title: BilingualText
  readonly line: BilingualText
  readonly categories: readonly StackCategory[]
  readonly keycaps: readonly KeycapSpec[]
}

export type CaseSectionId = 'overview' | 'problem' | 'details'

export interface CaseSectionSpec {
  readonly id: CaseSectionId
  readonly label: BilingualText
}

interface RoomDefBase<
  Id extends RoomId,
  Kind extends RoomKind,
  Side extends RoomSide = RoomSide,
> {
  readonly id: Id
  readonly kind: Kind
  readonly side: Side
  readonly label: BilingualText
  readonly previewEyebrow: BilingualText
  readonly previewSub: BilingualText
  readonly accentHex: string
  readonly toy: ToySpec
}

export interface AboutRoomDef extends RoomDefBase<'about', 'about', 'top'> {
  readonly content: AboutContent
}

export interface StackRoomDef extends RoomDefBase<'stack', 'stack', 'bottom'> {
  readonly content: StackContent
}

export interface ProjectRoomDef
  extends RoomDefBase<ProjectRoomId, 'project', 'left' | 'right'> {
  readonly content: ProjectContent
}

export type RoomDef = AboutRoomDef | StackRoomDef | ProjectRoomDef
