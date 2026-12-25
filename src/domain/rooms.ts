import { ABOUT_CONTENT, STACK_COPY } from './copy'
import { ROOM_IDS, type ProjectRoomId, type RoomId } from './roomIds'
import { STACK_CATEGORIES } from './stack'
import type {
  AboutContent,
  BilingualText,
  ProjectSummary,
  RoomSide,
  StackContent,
  CharmAnchors,
} from './types'

type RoomKind = 'about' | 'stack' | 'project'

interface RoomDefBase<
  Id extends RoomId,
  Kind extends RoomKind,
  Side extends RoomSide = RoomSide,
> {
  readonly id: Id
  readonly kind: Kind
  readonly side: Side
  readonly label: BilingualText
  readonly previewSub: BilingualText
  readonly accentHex: string
  readonly anchors: CharmAnchors
}

export interface AboutRoomDef extends RoomDefBase<'about', 'about', 'top'> {
  readonly content: AboutContent
}

export interface StackRoomDef extends RoomDefBase<'stack', 'stack', 'bottom'> {
  readonly content: StackContent
}

export type ProjectRoomDef = {
  [Id in ProjectRoomId]: RoomDefBase<Id, 'project', 'left' | 'right'> & {
    readonly content: ProjectSummary
  }
}[ProjectRoomId]

export type RoomDef = AboutRoomDef | StackRoomDef | ProjectRoomDef

type RoomRegistry = { readonly [Room in RoomDef as Room['id']]: Room }

export const ROOM_REGISTRY: RoomRegistry = {
  about: {
    id: 'about',
    kind: 'about',
    side: 'top',
    label: { en: 'About', zh: '关于' },
    previewSub: {
      en: 'Hong Kong (UTC+8) · Full-Stack Developer',
      zh: '香港 (UTC+8) · 全栈开发',
    },
    accentHex: '#35536B',
    anchors: {
      wide: [0.16, 0.22],
      portrait: [0.27, 0.17],
    },
    content: ABOUT_CONTENT,
  },
  agents: {
    id: 'agents',
    kind: 'project',
    side: 'left',
    label: { en: 'Footnote', zh: 'Footnote' },
    previewSub: {
      en: 'Ask about project files and check the source beside each answer.',
      zh: '向项目文件提问，在回答旁边核对原文。',
    },
    accentHex: '#B15C13',
    anchors: {
      wide: [0.2, 0.75],
      portrait: [0.25, 0.65],
    },
    content: {
      tagline: { en: 'An AI agent for project documents', zh: '帮团队查阅和起草项目文档的 AI 助手' },
      role: { en: 'Full-stack developer', zh: '全栈开发' },
      thesis: {
        en: 'I built this for teams working with reports, drawings and spreadsheets. I’m using the name Footnote and sample documents for this tour.',
        zh: '我为经常要翻阅报告、图纸和表格的团队做了这款内部工具。这里用 Footnote 作为演示名称，截图里的文件都是样本。',
      },
      stack: ['Next.js', 'TypeScript', 'PostgreSQL', 'Drizzle', 'MinIO', 'OpenSandbox', 'PDF.js'],
    },
  },
  operations: {
    id: 'operations',
    kind: 'project',
    side: 'left',
    label: { en: 'Daybook', zh: 'Daybook' },
    previewSub: {
      en: 'Record restaurant sales offline and check them against card payments.',
      zh: '离线记录餐厅营业额，联网后核对收款数据。',
    },
    accentHex: '#0C7665',
    anchors: {
      wide: [0.5, 0.75],
      portrait: [0.75, 0.65],
    },
    content: {
      tagline: { en: 'Daily sales reports for restaurants', zh: '餐厅营业日报与对账' },
      role: { en: 'Full-stack developer', zh: '全栈开发' },
      thesis: {
        en: 'I designed two views for the same report. At the till, most of the work is entering numbers. At the desk, it’s checking where they came from. The screenshots use sample data.',
        zh: '同一份日报，我做了两个视图。收银台需要快速录入数字，会计则要核对每笔数字的来源。以下截图均使用模拟数据。',
      },
      stack: ['Next.js', 'TypeScript', 'Python', 'FastAPI', 'MongoDB', 'MinIO', 'Playwright'],
    },
  },
  plotline: {
    id: 'plotline',
    kind: 'project',
    side: 'right',
    label: { en: 'Plotline', zh: 'Plotline' },
    previewSub: {
      en: 'Forecast power demand and spot unusual sensor readings.',
      zh: '预测用电需求，找出传感器读数中的异常。',
    },
    accentHex: '#08776F',
    anchors: {
      wide: [0.8, 0.75],
      portrait: [0.5, 0.85],
    },
    content: {
      tagline: { en: 'Forecasting power demand in buildings', zh: '楼宇用电预测与设备异常分析' },
      role: { en: 'Full-stack developer', zh: '全栈开发' },
      thesis: {
        en: 'I built Plotline to explore sensor data and run models locally. For this example I simulated three weeks of hourly readings from three air handling units on a campus.',
        zh: '我做了 Plotline，让工程师在本地查看传感器数据、运行模型。这次用校园里三台空调机组，模拟了连续三周的每小时读数。',
      },
      stack: ['React', 'TypeScript', 'Python', 'FastAPI', 'SQLite'],
    },
  },
  stack: {
    id: 'stack',
    kind: 'stack',
    side: 'bottom',
    label: { en: 'Tech Stack', zh: '技术栈' },
    previewSub: {
      en: 'TS · React · Next.js · Node · FastAPI · AI',
      zh: 'TS · React · Next.js · Node · FastAPI · AI',
    },
    accentHex: '#2D6A58',
    anchors: {
      wide: [0.84, 0.22],
      portrait: [0.73, 0.17],
    },
    content: {
      title: STACK_COPY.title,
      line: STACK_COPY.line,
      categories: STACK_CATEGORIES,
    },
  },
}

export const ROOM_LIST: readonly RoomDef[] = ROOM_IDS.map((id) => ROOM_REGISTRY[id])

export function isRoomId(value: string): value is RoomId {
  return Object.prototype.hasOwnProperty.call(ROOM_REGISTRY, value)
}

export function getRoom<K extends RoomId>(id: K): RoomRegistry[K] {
  return ROOM_REGISTRY[id]
}
