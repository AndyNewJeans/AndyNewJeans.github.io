import type { ReactNode } from 'react'
import type { ResolvedTheme, UseCopyActionOptions } from '@/platform'

export interface GlassSegmentedOption<T extends string> {
  readonly value: T
  readonly label: ReactNode
  readonly icon?: ReactNode
  readonly 'aria-label'?: string
}

export interface GlassSegmentedProps<T extends string> {
  readonly options: readonly GlassSegmentedOption<T>[]
  readonly value: T
  readonly onValueChange: (value: T) => void
  readonly 'aria-label': string
  readonly size?: 'sm' | 'md' | 'lg'
  readonly highlightClassName?: string
  readonly className?: string
}

export interface GlassSwitchProps {
  readonly checked: boolean
  readonly onChange: (checked: boolean) => void
  readonly label: string
  readonly theme: ResolvedTheme
  readonly color?: string
  readonly size?: 'sm' | 'md' | 'lg'
  readonly disabled?: boolean
  readonly className?: string
}

export interface GlassCopyActionProps extends UseCopyActionOptions {
  readonly size?: 'sm' | 'md' | 'lg'
  readonly tint?: number
  readonly className?: string
}

export interface GlassNotificationsProps {
  readonly side?: 'top' | 'bottom'
  readonly align?: 'start' | 'center' | 'end'
  readonly offset?: number
}
