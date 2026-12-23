import { GlassLayer } from '@/components/liquid-glass/glass-layer'
import { GLASS_OPTICS_PRESETS } from './opticsPresets'
import type { GlassSurfaceProps } from './types'

export function GlassSurface({
  preset,
  blur,
  tint,
  backdrop = '.optical-basin',
  except = '.glass-block-item',
  live = true,
  swell = true,
  pull = false,
  disabled = false,
}: GlassSurfaceProps) {
  return (
    <GlassLayer
      material="clear"
      backdrop={backdrop}
      except={except}
      live={live}
      swell={swell}
      pull={pull}
      disabled={disabled}
      blur={blur}
      tint={tint}
      optics={GLASS_OPTICS_PRESETS[preset]}
    />
  )
}
