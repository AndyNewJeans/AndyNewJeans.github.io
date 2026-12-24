import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control'
import { lazy, Suspense } from 'react'
import type { GlassSegmentedProps } from './types'

// Keep the radios mounted and keyboard-operable while the lens downloads.
const GlassLens = lazy(() =>
  import('@/components/liquid-glass/glass-lens')
    .then((m) => ({ default: m.GlassLens }))
    .catch(() => ({ default: () => <></> })),
)

const sizes = {
  sm: 'h-7 px-3 text-xs',
  md: 'h-8 px-3.5 text-[13px]',
  lg: 'h-10 px-4 text-sm',
}

export function GlassSegmented<T extends string>({
  options,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  size = 'md',
  highlightClassName = 'bg-white dark:bg-neutral-700',
  className = '',
}: GlassSegmentedProps<T>) {
  return (
    <SegmentedControl<T>
      aria-label={ariaLabel}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next)
      }}
      orientation="horizontal"
      data-glass-host=""
      className={`relative isolate inline-flex items-center gap-1 rounded-full bg-black/[0.05] p-1 dark:bg-white/[0.08] ${className}`}
    >
      <Suspense fallback={null}>
        <GlassLens value={value} orientation="horizontal" />
      </Suspense>
      {options.map((option) => {
        const selected = option.value === value
        const tone = selected
          ? 'text-neutral-900 dark:text-white [[data-glass-traveling]_&]:text-neutral-500 dark:[[data-glass-traveling]_&]:text-neutral-400'
          : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
        return (
          <SegmentedControlItem
            key={option.value}
            value={option.value}
            aria-label={option['aria-label']}
            className={`relative inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-colors duration-200 outline-none [[data-glass-moving]_&]:transition-none select-none ${sizes[size]} ${tone}`}
          >
            {selected && (
              <span
                aria-hidden
                data-glass-highlight=""
                className={`absolute inset-0 rounded-full [[data-glass-moving]_&]:opacity-0 ${highlightClassName}`}
              />
            )}
            {option.icon && <span className="relative z-20 flex">{option.icon}</span>}
            <span className="relative z-20">{option.label}</span>
          </SegmentedControlItem>
        )
      })}
    </SegmentedControl>
  )
}
