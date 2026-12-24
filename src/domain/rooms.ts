import { ABOUT_CONTENT, STACK_COPY } from './copy'
import { STACK_CATEGORIES } from './stack'
import type {
  AboutContent,
  BilingualText,
  ProjectContent,
  ProjectSummary,
  RoomSide,
  StackContent,
  ToySpec,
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
  readonly toy: ToySpec
}

export interface AboutRoomDef extends RoomDefBase<'about', 'about', 'top'> {
  readonly content: AboutContent
}

export interface StackRoomDef extends RoomDefBase<'stack', 'stack', 'bottom'> {
  readonly content: StackContent
}

export type ProjectRoomDef<Id extends ProjectRoomId = ProjectRoomId> = {
  [K in Id]: RoomDefBase<K, 'project', 'left' | 'right'> & {
    readonly content: K extends 'plotline' ? ProjectSummary : ProjectContent
  }
}[Id]

export type RoomDef = AboutRoomDef | StackRoomDef | ProjectRoomDef

type RoomDefFor<K extends RoomId> = K extends 'about'
  ? AboutRoomDef
  : K extends 'stack'
    ? StackRoomDef
    : K extends ProjectRoomId
      ? ProjectRoomDef<K>
      : never

export type RoomRegistry = {
  readonly [K in RoomId]: RoomDefFor<K>
}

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
    toy: {
      wideShape: { w: 184, h: 184, radius: 9999 },
      compactShape: { w: 110, h: 110, radius: 9999 },
      wideAnchor: [0.16, 0.22],
      compactAnchor: [0.27, 0.17],
      driftPhase: 0.3,
      driftSpeed: 0.56,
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
    toy: {
      wideShape: { w: 169, h: 169, radius: 9999 },
      compactShape: { w: 102, h: 102, radius: 9999 },
      wideAnchor: [0.2, 0.75],
      compactAnchor: [0.25, 0.65],
      driftPhase: 2.6,
      driftSpeed: 0.84,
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
    label: { en: 'Operations', zh: '运营对账' },
    previewSub: {
      en: 'File daily reports offline and reconcile the figures back at the desk.',
      zh: '离线填写日报，联网后交给后台核对。',
    },
    accentHex: '#2D6A58',
    toy: {
      wideShape: { w: 200, h: 200, radius: 20 },
      compactShape: { w: 114, h: 114, radius: 14 },
      wideAnchor: [0.5, 0.765],
      compactAnchor: [0.75, 0.65],
      driftPhase: 3.75,
      driftSpeed: 0.56,
    },
    content: {
      titleLead: { en: 'Operations &', zh: '运营与' },
      titleAccent: { en: 'Accounting PWA', zh: '对账 PWA' },
      tagline: {
        en: 'Staff record the day’s figures on a phone. Admins reconcile them on a larger screen.',
        zh: '员工用手机记录当天的数据，管理员在大屏幕上完成对账。',
      },
      thesis: {
        en: 'I built a Next.js progressive web app for phones, tablets and desktops. A Python FastAPI backend handles reports, reconciliation and scheduled jobs.',
        zh: '我用 Next.js 开发了适配手机、平板和电脑的渐进式网页应用，用 Python FastAPI 处理日报、对账和定时任务。',
      },
      role: { en: 'Full-Stack', zh: '全栈开发' },
      problem: {
        en: 'Staff need to finish a daily report even when the connection drops. Admins need the same figures for reconciliation.',
        zh: '即使网络中断，员工也得完成日报。管理员随后还要用同一份数据对账。',
      },
      solution: {
        en: 'Staff can save a report offline and submit it once they reconnect. Admins can then compare the totals.',
        zh: '员工可以离线保存日报，恢复网络后再提交。管理员随后就能核对各项合计。',
      },
      built: [
        {
          lead: { en: 'Offline reporting', zh: '离线填报' },
          rest: {
            en: 'I used Serwist and Workbox to keep the reporting interface available offline.',
            zh: '我用 Serwist 和 Workbox 让员工在断网时也能打开填报界面。',
          },
        },
        {
          lead: { en: 'Admin review', zh: '后台核对' },
          rest: {
            en: 'The reconciliation view brings daily figures together so admins can spot differences.',
            zh: '对账页面汇总每日数据，方便管理员找出差额。',
          },
        },
        {
          lead: { en: 'Automation', zh: '自动化' },
          rest: {
            en: 'I used Playwright to automate browser tasks and scheduled recurring work on the backend.',
            zh: '我用 Playwright 自动执行浏览器操作，在后端安排周期性任务。',
          },
        },
      ],
      craft: [
        {
          lead: { en: 'Records and files', zh: '记录与文件' },
          rest: {
            en: 'MongoDB stores report data. MinIO stores the associated files.',
            zh: 'MongoDB 保存日报数据，MinIO 存放相关文件。',
          },
        },
        {
          lead: { en: 'Workflow tests', zh: '流程测试' },
          rest: {
            en: 'I used Vitest for individual checks and Playwright for end-to-end tests of the reporting flow.',
            zh: '我用 Vitest 做单元测试，用 Playwright 对填报流程做端到端测试。',
          },
        },
      ],
      stack: [
        'Next.js',
        'Serwist / Workbox',
        'Python (FastAPI)',
        'MongoDB',
        'MinIO',
        'Vitest',
        'Playwright',
      ],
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
    toy: {
      wideShape: { w: 164, h: 164, radius: 26 },
      compactShape: { w: 100, h: 100, radius: 20 },
      wideAnchor: [0.8, 0.75],
      compactAnchor: [0.5, 0.85],
      driftPhase: 4.9,
      driftSpeed: 0.7,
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
    toy: {
      wideShape: { w: 178, h: 178, radius: 22 },
      compactShape: { w: 110, h: 110, radius: 18 },
      wideAnchor: [0.84, 0.22],
      compactAnchor: [0.73, 0.17],
      driftPhase: 1.45,
      driftSpeed: 0.7,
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

export function getProjectRoom(id: RoomId): ProjectRoomDef | undefined {
  const room = ROOM_REGISTRY[id]
  return room.kind === 'project' ? room : undefined
}

export function getNextRoomId(id: RoomId): RoomId {
  const idx = ROOM_IDS.indexOf(id)
  return ROOM_IDS[(idx + 1) % ROOM_IDS.length] ?? ROOM_IDS[0]
}
