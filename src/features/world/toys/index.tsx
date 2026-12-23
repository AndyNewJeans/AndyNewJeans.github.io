import type { ComponentType } from 'react'
import type { RoomId } from '@/domain'
import { AnalogGaugeToy } from './AnalogGaugeToy'
import { BraunClockToy } from './BraunClockToy'
import { JewelerLoupeToy } from './JewelerLoupeToy'
import { KeycapTesterToy } from './KeycapTesterToy'
import { PaperTicketToy } from './PaperTicketToy'
import type { ToyRendererProps } from './types'

export const TOY_RENDERERS: Record<RoomId, ComponentType<ToyRendererProps>> = {
  about: BraunClockToy,
  'ai-rag': JewelerLoupeToy,
  'order-flow': PaperTicketToy,
  analytics: AnalogGaugeToy,
  stack: KeycapTesterToy,
}

export type { ToyRendererProps }
