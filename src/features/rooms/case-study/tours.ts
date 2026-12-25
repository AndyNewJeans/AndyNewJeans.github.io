import type { ProjectRoomId } from '@/domain'
import { FootnoteCover } from './agents/FootnoteCover'
import { FootnoteStory } from './agents/FootnoteStory'
import { footnote } from './agents/tour'
import { DaybookCover } from './operations/DaybookCover'
import { DaybookStory } from './operations/DaybookStory'
import { daybook } from './operations/tour'
import { ForecastCover } from './plotline/ForecastCover'
import { PlotlineStory } from './plotline/PlotlineStory'
import { plotline } from './plotline/tour'
import type { ProductTour } from './tour/types'

export const tours = {
  agents: { ...footnote, Cover: FootnoteCover, Story: FootnoteStory },
  operations: { ...daybook, Cover: DaybookCover, Story: DaybookStory },
  plotline: { ...plotline, Cover: ForecastCover, Story: PlotlineStory },
} satisfies Record<ProjectRoomId, ProductTour>
