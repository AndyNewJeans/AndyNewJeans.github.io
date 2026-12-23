import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import type { GlassSegmentedProps } from './types'

export function GlassSegmented<T extends string>({
  options,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  size = 'md',
  highlightClassName,
  className,
}: GlassSegmentedProps<T>) {
  return (
    <GlassTabs<T>
      aria-label={ariaLabel}
      options={options}
      value={value}
      onValueChange={onValueChange}
      size={size}
      {...(highlightClassName !== undefined ? { highlightClassName } : {})}
      {...(className !== undefined ? { className } : {})}
    />
  )
}
