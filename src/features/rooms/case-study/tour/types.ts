import type { ComponentType } from 'react'
import type { BilingualText, CaseSectionSpec, Lang } from '@/domain'

export interface TourScreen extends CaseSectionSpec {
  readonly src: string
  readonly width: number
  readonly height: number
  readonly detail: readonly [number, number] // Pixel to center when zooming from the toolbar.
  readonly title: BilingualText
  readonly description: BilingualText
  readonly alt: BilingualText
}

export interface CoverProps {
  readonly lang: Lang
}

export interface StoryProps {
  readonly lang: Lang
  readonly open: (id: TourScreen['id']) => void
}

export interface ProductTour {
  readonly icon: string
  readonly screens: readonly [TourScreen, ...TourScreen[]]
  readonly chapters: readonly CaseSectionSpec[]
  readonly intro: {
    readonly platform: BilingualText
    readonly problem: BilingualText
    readonly solution: BilingualText
  }
  readonly Story: ComponentType<StoryProps>
  readonly Cover: ComponentType<CoverProps>
}
