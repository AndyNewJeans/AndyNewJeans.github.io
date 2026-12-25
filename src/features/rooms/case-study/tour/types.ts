import type { ButtonHTMLAttributes, ComponentType } from 'react'
import type { BilingualText, Lang } from '@/domain'

export interface Capture {
  readonly src: string
  readonly width: number
  readonly height: number
}

export interface TourScreen extends Capture {
  readonly id: string
  readonly detail: readonly [number, number] // Focal point in the original screenshot.
  readonly title: BilingualText
  readonly description: BilingualText
  readonly alt: BilingualText
}

export interface Chapter {
  readonly id: string
  readonly label: BilingualText
}

// The cover opens the first screen. Chapters follow the article and can
// refer to several screenshots, or to none at all.
export interface TourData {
  readonly icon: string
  readonly screens: readonly [TourScreen & { readonly id: 'overview' }, ...TourScreen[]]
  readonly chapters: readonly Chapter[]
  readonly intro: {
    readonly platform: BilingualText
    readonly problem: BilingualText
    readonly solution: BilingualText
  }
}

export interface CoverProps {
  readonly lang: Lang
}

export interface StoryProps<T extends TourData = TourData> {
  readonly lang: Lang
  readonly screenButton: (
    id: T['screens'][number]['id'],
    view?: 'fit' | 'detail',
  ) => ButtonHTMLAttributes<HTMLButtonElement>
}

export interface ProductTour extends TourData {
  readonly Story: ComponentType<StoryProps>
  readonly Cover: ComponentType<CoverProps>
}
