import { Switch } from '@/components/liquid-glass/controls/Switch'
import type { GlassSwitchProps } from './types'

export function GlassSwitch({
  checked,
  onChange,
  label,
  theme,
  color,
  size = 'sm',
  disabled = false,
  className,
}: GlassSwitchProps) {
  const control = (
    <Switch
      size={size}
      checked={checked}
      theme={theme}
      {...(color !== undefined ? { color } : {})}
      label={label}
      disabled={disabled}
      onChange={onChange}
    />
  )

  if (!className) {
    return control
  }

  return <div className={className}>{control}</div>
}
