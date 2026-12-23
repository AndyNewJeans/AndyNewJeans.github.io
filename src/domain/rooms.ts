import { ABOUT_CONTENT, STACK_COPY } from './copy'
import { STACK_CATEGORIES } from './stack'
import type {
  AboutContent,
  BilingualText,
  ProjectContent,
  RoomSide,
  StackContent,
  ToySpec,
} from './types'

export const PROJECT_ROOM_IDS = ['ai-rag', 'order-flow', 'analytics'] as const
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

export interface ProjectRoomDef<Id extends ProjectRoomId = ProjectRoomId>
  extends RoomDefBase<Id, 'project', 'left' | 'right'> {
  readonly content: ProjectContent
}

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
  'ai-rag': {
    id: 'ai-rag',
    kind: 'project',
    side: 'left',
    label: { en: 'AI & RAG', zh: 'AI & RAG' },
    previewSub: {
      en: 'Streaming chat apps with tool use, MCP, and grounded retrieval.',
      zh: '集成工具调用、MCP 与知识检索的多模型流式对话应用。',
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
      titleLead: { en: 'AI Agent &', zh: 'AI 智能体与' },
      titleAccent: { en: 'RAG Chat', zh: 'RAG 对话' },
      tagline: {
        en: 'A chat app that shows you where each answer came from.',
        zh: '一个能直接查看回答出处的聊天应用。',
      },
      thesis: {
        en: 'I built one React chat for both OpenAI and Claude. I mapped their responses to a shared event format so the same interface can show searches, tool calls and replies as they happen.',
        zh: '我用 React 搭了聊天界面，把 OpenAI 和 Claude 的检索、工具调用和回复统一成一套事件。切换模型后，聊天方式还是一样。',
      },
      role: { en: 'Full-Stack', zh: '全栈开发' },
      problem: {
        en: 'The chat went quiet during a search. When the answer arrived, I couldn’t tell where it came from.',
        zh: '搜索时，聊天窗口一直没有动静。等回答出来了，我也不知道它的依据是什么。',
      },
      solution: {
        en: 'I made the search visible in the chat and added a link from each answer to the passage it used.',
        zh: '我把搜索进度放进了对话里，还给回答加上了链接，点一下就能核对原文。',
      },
      built: [
        {
          lead: { en: 'Document search', zh: '文档检索' },
          rest: {
            en: 'The app finds relevant passages and sends them to the model with your question.',
            zh: '应用先找到相关段落，再把原文和你的问题一起交给模型。',
          },
        },
        {
          lead: { en: 'Tool calls', zh: '工具调用' },
          rest: {
            en: 'I connected MCP tools through the Claude Agent SDK. You can see which tool is running.',
            zh: '我通过 Claude Agent SDK 接入 MCP 工具。对话里会显示正在使用的工具。',
          },
        },
        {
          lead: { en: 'Live replies', zh: '实时回复' },
          rest: {
            en: 'You can start reading as soon as the first words come through.',
            zh: '模型一开始回复，你就能边生成边阅读。',
          },
        },
      ],
      craft: [
        {
          lead: { en: 'Checking tool calls', zh: '校验数据' },
          rest: {
            en: 'I check the inputs and results of each tool against a typed schema.',
            zh: '我用类型定义校验每个工具的输入参数和返回结果。',
          },
        },
        {
          lead: { en: 'Keyboard navigation', zh: '键盘操作' },
          rest: {
            en: 'I made the chat controls usable from the keyboard and used Tailwind CSS to fit the layout to smaller screens.',
            zh: '聊天控件支持键盘操作。我还用 Tailwind CSS 调整了小屏幕上的布局。',
          },
        },
      ],
      stack: [
        'TypeScript',
        'React',
        'Next.js',
        'OpenAI API',
        'Claude API',
        'Claude Agent SDK',
        'MCP',
        'RAG',
      ],
    },
  },
  'order-flow': {
    id: 'order-flow',
    kind: 'project',
    side: 'left',
    label: { en: 'Order Flow', zh: '订单流程' },
    previewSub: {
      en: 'Text, voice notes, and PDFs turned into structured orders.',
      zh: '文本、语音与图片/PDF 自动转化为结构化审核订单。',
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
      titleLead: { en: 'Multimodal', zh: '多模态' },
      titleAccent: { en: 'Order Flow', zh: '订单自动化' },
      tagline: {
        en: 'Turn texts, voice notes, photos and PDFs into orders you can check.',
        zh: '把文字、语音、照片和 PDF 整理成可以核对的订单。',
      },
      thesis: {
        en: 'I built the review screen in Next.js. A Node.js worker reads the files in the background, so you can upload the next order while the first one is processing.',
        zh: '我用 Next.js 做了审核界面，文件交给 Node.js 在后台解析。上一单还在处理时，就能接着上传下一单。',
      },
      role: { en: 'Full-Stack', zh: '全栈开发' },
      problem: {
        en: 'One customer sends a voice note. The next sends a photo. Copying every item by hand makes it easy to miss a quantity.',
        zh: '有人发语音，有人拍照下单。每一项都要手动录入，一不留神就会抄错数量。',
      },
      solution: {
        en: 'I put the original message beside the draft order and highlighted the details that need a second look.',
        zh: '我把原始消息和订单草稿并排放在一起，标出需要再核对的地方。',
      },
      built: [
        {
          lead: { en: 'One order format', zh: '统一订单格式' },
          rest: {
            en: 'Text, transcribed audio and scanned files all turn into the same list of items and quantities.',
            zh: '文字、语音转写和扫描件都整理成格式一致的商品和数量清单。',
          },
        },
        {
          lead: { en: 'Order history', zh: '处理记录' },
          rest: {
            en: 'I use Prisma and PostgreSQL to track each step and link the order to the original file in S3 or R2.',
            zh: '用 Prisma 和 PostgreSQL 记录处理步骤，保留指向 S3 或 R2 原件的链接。',
          },
        },
        {
          lead: { en: 'Side-by-side review', zh: '对照审核' },
          rest: {
            en: 'Reviewers can check a flagged field against the original before confirming the order.',
            zh: '确认订单前，审核人员可以对照原件检查标记的字段。',
          },
        },
      ],
      craft: [
        {
          lead: { en: 'Background processing', zh: '后台处理' },
          rest: {
            en: 'Text recognition and audio transcription run separately from the upload.',
            zh: '文字识别和语音转写在上传完成后独立运行。',
          },
        },
        {
          lead: { en: 'Safe retries', zh: '失败重试' },
          rest: {
            en: 'If a job fails, it can run again against the saved file without creating a duplicate order.',
            zh: '任务失败时，可以用已保存的原件重试，避免重复创建订单。',
          },
        },
      ],
      stack: [
        'TypeScript',
        'Next.js',
        'Node.js',
        'PostgreSQL',
        'Prisma',
        'S3 / R2',
        'OpenAI / Claude',
      ],
    },
  },
  analytics: {
    id: 'analytics',
    kind: 'project',
    side: 'right',
    label: { en: 'Analytics', zh: '数据分析' },
    previewSub: {
      en: 'React dashboards powered by FastAPI, SQL pipelines, and CI.',
      zh: 'React 前端搭配 FastAPI、SQL 定时管道与全链路测试。',
    },
    accentHex: '#9C7838',
    toy: {
      wideShape: { w: 164, h: 164, radius: 26 },
      compactShape: { w: 100, h: 100, radius: 20 },
      wideAnchor: [0.8, 0.75],
      compactAnchor: [0.5, 0.85],
      driftPhase: 4.9,
      driftSpeed: 0.7,
    },
    content: {
      titleLead: { en: 'Analytics &', zh: '全栈数据与' },
      titleAccent: { en: 'Workflows', zh: '流程系统' },
      tagline: {
        en: 'A dashboard that keeps the team’s reports up to date.',
        zh: '定时更新团队报表的数据看板。',
      },
      thesis: {
        en: 'I used SQL and DuckDB to pull the numbers together, then built a FastAPI service to send filtered results to the React dashboard.',
        zh: '我用 SQL 和 DuckDB 汇总数据，再用 FastAPI 把筛选结果传给 React 看板。',
      },
      role: { en: 'Full-Stack', zh: '全栈开发' },
      problem: {
        en: 'The team had to export a new spreadsheet for every update. A change to a source column could throw off the report.',
        zh: '每次更新都要重新导出表格。数据源里改动一列，报表就可能算错。',
      },
      solution: {
        en: 'I scheduled the updates and built a dashboard where the team can filter the latest figures themselves.',
        zh: '我让报表定时更新，团队成员随时都能打开看板，自己筛选最新数据。',
      },
      built: [
        {
          lead: { en: 'Scheduled reports', zh: '定时报表' },
          rest: {
            en: 'Each job collects fresh records and recalculates the totals for the dashboard.',
            zh: '任务定时读取新记录，重新计算看板上的汇总数据。',
          },
        },
        {
          lead: { en: 'Filtered queries', zh: '筛选查询' },
          rest: {
            en: 'I built typed Python endpoints for queries across PostgreSQL, SQLite and DuckDB.',
            zh: '我用带类型定义的 Python 接口查询 PostgreSQL、SQLite 和 DuckDB。',
          },
        },
        {
          lead: { en: 'Responsive tables', zh: '响应式表格' },
          rest: {
            en: 'The React and Next.js views let the team narrow down results on a phone or laptop.',
            zh: '团队成员可以在手机或电脑上用 React 和 Next.js 界面筛选数据。',
          },
        },
      ],
      craft: [
        {
          lead: { en: 'Checks on every push', zh: '每次提交自动测试' },
          rest: {
            en: 'GitHub Actions runs pytest for the API, Vitest for the frontend and Playwright for the full workflow.',
            zh: 'GitHub Actions 用 pytest 检查 API，用 Vitest 测试前端，再用 Playwright 验证完整流程。',
          },
        },
        {
          lead: { en: 'Consistent builds', zh: '一致的构建环境' },
          rest: {
            en: 'I use Docker to reproduce the build environment and run lint checks on both Python and TypeScript.',
            zh: '我用 Docker 复现构建环境，并对 Python 和 TypeScript 代码做静态检查。',
          },
        },
      ],
      stack: [
        'React',
        'Next.js',
        'Python (FastAPI)',
        'PostgreSQL',
        'DuckDB',
        'Playwright',
        'Vitest',
        'pytest',
      ],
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
