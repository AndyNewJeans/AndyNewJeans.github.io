import { ABOUT_CONTENT, STACK_COPY } from './copy'
import { STACK_CATEGORIES } from './stack'
import type {
  AboutContent,
  BilingualText,
  ProjectContent,
  ProjectSummary,
  RoomSide,
  StackContent,
  CharmAnchors,
} from './types'

export const PROJECT_ROOM_IDS = ['agents', 'operations', 'plotline'] as const
export type ProjectRoomId = (typeof PROJECT_ROOM_IDS)[number]

// Canonical room order driving BOTH DOM focus/Tab order and docked strip slot order.
export const ROOM_IDS = ['about', ...PROJECT_ROOM_IDS, 'stack'] as const
export type RoomId = (typeof ROOM_IDS)[number]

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

export type ProjectRoomDef<Id extends ProjectRoomId = ProjectRoomId> = {
  [K in Id]: RoomDefBase<K, 'project', 'left' | 'right'> & {
    readonly content: K extends 'agents' ? ProjectContent : ProjectSummary
  }
}[Id]

export type RoomDef = AboutRoomDef | StackRoomDef | ProjectRoomDef

type RoomRegistry = { readonly [Room in RoomDef as Room['id']]: Room }

export const ROOM_REGISTRY: RoomRegistry = {
  about: {
    id: 'about',
    kind: 'about',
    side: 'top',
    label: { en: 'About', zh: '关于' },
    previewSub: {
      en: 'Hong Kong (UTC+8) · Remote Full-Stack',
      zh: '香港 (UTC+8) · 远程全栈开发',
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
    label: { en: 'AI Agents', zh: 'AI 智能体' },
    previewSub: {
      en: 'Ask an agent to query tools, run code and publish an app for your team.',
      zh: '让智能体调用工具、运行代码，为团队发布应用。',
    },
    accentHex: '#35536B',
    anchors: {
      wide: [0.2, 0.75],
      portrait: [0.25, 0.65],
    },
    content: {
      titleLead: { en: 'AI Agent', zh: 'AI 智能体' },
      titleAccent: { en: 'Workspace', zh: '工作空间' },
      tagline: {
        en: 'A shared place to turn a question into an internal web app.',
        zh: '从提出问题到发布内部应用，整个团队都能在同一处协作。',
      },
      thesis: {
        en: 'I built the workspace in Next.js and used PostgreSQL to keep conversation history. Teams can pick up a previous discussion and put the agent’s work on a schedule.',
        zh: '我用 Next.js 搭建工作空间，用 PostgreSQL 保存对话历史。团队可以接着上次的讨论继续工作，也能让智能体定时执行任务。',
      },
      role: { en: 'Full-Stack', zh: '全栈开发' },
      problem: {
        en: 'A teammate needs a live view of a changing dataset. A single answer in a chat goes out of date quickly.',
        zh: '同事需要随时查看不断变化的数据，而聊天里的一次性回答很快就会过时。',
      },
      solution: {
        en: 'The agent queries internal tools, runs code against the results and publishes a web app the team can revisit.',
        zh: '智能体调用内部工具，运行代码处理查询结果，再发布一个团队可以反复使用的网页应用。',
      },
      built: [
        {
          lead: { en: 'Tool queries', zh: '工具查询' },
          rest: {
            en: 'Ask a question in plain language and the agent queries the tools available to that workspace.',
            zh: '用日常语言提问，智能体会调用当前工作空间可用的工具。',
          },
        },
        {
          lead: { en: 'Code execution', zh: '运行代码' },
          rest: {
            en: 'The agent can run code on the files in the workspace and use the results in its reply.',
            zh: '智能体可以对工作空间里的文件运行代码，并在回答中使用结果。',
          },
        },
        {
          lead: { en: 'Internal apps', zh: '内部应用' },
          rest: {
            en: 'Publish the result as an interactive page for teammates to use.',
            zh: '把结果发布成交互式网页，方便同事直接使用。',
          },
        },
      ],
      craft: [
        {
          lead: { en: 'Workspace isolation', zh: '空间隔离' },
          rest: {
            en: 'Each workspace has its own files, permissions and execution environment.',
            zh: '每个工作空间都有独立的文件、权限和执行环境。',
          },
        },
        {
          lead: { en: 'Recurring work', zh: '重复任务' },
          rest: {
            en: 'Scheduled jobs run at a set time. Webhooks let another tool trigger a job when something changes.',
            zh: '任务可以定时运行，也可以在其他工具有更新时由 Webhook 触发。',
          },
        },
      ],
      stack: [
        'Next.js',
        'PostgreSQL',
        'AI Agents',
        'Webhooks',
      ],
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
      tagline: {
        en: 'Restaurant staff record daily sales on a phone. Accountants check them against payment records.',
        zh: '餐厅员工用手机填日报，会计在电脑上核对收款记录。',
      },
      role: { en: 'Full-stack developer', zh: '全栈开发' },
      thesis: {
        en: 'I built a Next.js PWA that saves drafts on the device. Each save carries a revision number so a stale draft can’t silently overwrite a newer one. On the backend, scheduled Playwright jobs collect payment records. FastAPI builds a second version of the report so accounting can compare it with the original.',
        zh: '我用 Next.js 开发了这款 PWA，把草稿保存在设备上。每次保存都带上版本号，避免旧草稿直接覆盖新内容。后端定时运行 Playwright 收集收款记录，FastAPI 据此生成核实版日报，方便会计与原件对照。',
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
      tagline: {
        en: 'A local workspace for building engineers to forecast power demand and investigate unusual readings.',
        zh: '为楼宇工程师打造的本地时序分析工具，用来预测用电需求、排查传感器异常。',
      },
      role: { en: 'Full-stack developer', zh: '全栈开发' },
      thesis: {
        en: 'I built two views of the same project. In Creator, I can test each step before sharing an analysis. In User, an engineer can run it on a new dataset. Both views use types generated from FastAPI, which streams progress back as local workers run the models.',
        zh: '我为同一个项目做了两个视图。在 Creator 里，我可以逐步验证分析流程，再把它分享出去。工程师在 User 里换一份数据就能重跑。两个视图共用由 FastAPI 生成的接口类型，本地任务运行时，后端会实时推送进度。',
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

export function getNextRoomId(id: RoomId): RoomId {
  const idx = ROOM_IDS.indexOf(id)
  return ROOM_IDS[(idx + 1) % ROOM_IDS.length] ?? ROOM_IDS[0]
}
