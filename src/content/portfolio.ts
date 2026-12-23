import type { Lang } from '../lib/i18n'

export type RoomId = 'about' | 'stack' | 'ai-rag' | 'order-flow' | 'analytics'
export type RoomSide = 'top' | 'bottom' | 'left' | 'right'

export interface BilingualText {
  en: string
  zh: string
}

export interface BoldItem {
  lead: BilingualText
  rest: BilingualText
}

export interface ProjectRoomData {
  id: 'ai-rag' | 'order-flow' | 'analytics'
  side: 'left' | 'right'
  shortTitle: BilingualText
  title: BilingualText
  titleLead: BilingualText
  titleAccent: BilingualText
  tagline: BilingualText
  thesis: BilingualText
  category: BilingualText
  role: BilingualText
  problem: BilingualText
  solution: BilingualText
  built: BoldItem[]
  craft: BoldItem[]
  stack: string[]
  accentHex: string
}

export interface StackCategory {
  id: string
  title: BilingualText
  relatedRooms: Array<'ai-rag' | 'order-flow' | 'analytics'>
  items: string[]
}

export interface RoomMeta {
  id: RoomId
  side: RoomSide
  label: BilingualText
  previewSub: BilingualText
  accentHex: string
}

export const GITHUB_URL = 'https://github.com/AndyNewJeans'
export const GITHUB_HANDLE = '@AndyNewJeans'

export const ROOM_ORDER: RoomId[] = [
  'about',
  'ai-rag',
  'order-flow',
  'analytics',
  'stack',
]

export const UI_COPY = {
  siteTitle: {
    en: 'Andy — Full-Stack Developer',
    zh: 'Andy — 全栈开发工程师',
  },
  heroTitle: {
    en: "Hi, I'm Andy.",
    zh: '你好，我是 Andy。',
  },
  heroSubtitle: {
    en: 'Full-stack developer building web apps and AI tools.',
    zh: '全栈开发者，打造 Web 应用与 AI 工具。',
  },
  homeAria: {
    en: 'Andy, return to home stage',
    zh: 'Andy，返回首页空间',
  },
  homeShort: {
    en: 'Stage',
    zh: '首页',
  },
  themeToDark: {
    en: 'Switch to night mode',
    zh: '切换到夜间模式',
  },
  themeToLight: {
    en: 'Switch to day mode',
    zh: '切换到日间模式',
  },
  langGroupAria: {
    en: 'Language switcher',
    zh: '语言切换',
  },
  skipToContent: {
    en: 'Skip to portfolio sections',
    zh: '跳转到作品集导航',
  },
  privacyNote: {
    en: 'Most production repos are private — happy to walk through architecture and demos in interviews.',
    zh: '多数生产仓库为私有，欢迎在面试中演示系统架构与实现细节。',
  },
  githubCta: {
    en: 'GitHub',
    zh: 'GitHub',
  },
  copyGithub: {
    en: 'Copy GitHub',
    zh: '复制 GitHub',
  },
  copying: {
    en: 'Copying',
    zh: '复制中',
  },
  copied: {
    en: 'Copied',
    zh: '已复制',
  },
  copiedToastTitle: {
    en: 'GitHub URL copied',
    zh: '已复制 GitHub 链接',
  },
  architectureHint: {
    en: 'Click a node',
    zh: '点击节点查看',
  },
  architectureHintTouch: {
    en: 'Tap a node',
    zh: '轻点节点查看',
  },
  nextRoom: {
    en: 'Next',
    zh: '下一项',
  },
}

export const ABOUT_DATA = {
  eyebrow: { en: 'About', zh: '关于' },
  headline: { en: 'Andy', zh: 'Andy' },
  role: {
    en: 'Remote Junior Full-Stack Developer',
    zh: '远程初级全栈开发工程师',
  },
  bio: [
    {
      en: 'Full-stack developer based in Hong Kong (UTC+8), building TypeScript/React interfaces, Node.js and Python APIs, and practical AI/LLM features.',
      zh: '常驻香港（UTC+8）的全栈开发者，专注 TypeScript / React 前端、Node.js 与 Python 后端服务以及实用 AI / LLM 功能。',
    },
    {
      en: 'I care about clean architecture, strict types, automated tests, and shipping real software end to end with remote teams.',
      zh: '重视清晰架构、严格类型约束与自动化测试，习惯与远程团队协作完成端到端交付。',
    },
  ] as BilingualText[],
}

export const STACK_INTRO = {
  eyebrow: { en: 'Tech Stack', zh: '技术栈' },
  title: { en: 'Tools I ship with.', zh: '常用技术栈。' },
  line: {
    en: 'Production tools across frontend, backend, data, AI workflows, and CI.',
    zh: '覆盖前端、后端、数据层、AI 工作流与自动测试。',
  },
}

export const STACK_CATEGORIES: StackCategory[] = [
  {
    id: 'frontend',
    title: { en: 'Frontend', zh: '前端与客户端' },
    relatedRooms: ['ai-rag', 'analytics'],
    items: [
      'TypeScript',
      'JavaScript',
      'React',
      'Next.js (App Router)',
      'Tailwind CSS',
      'Accessible UI',
      'PWA',
    ],
  },
  {
    id: 'backend',
    title: { en: 'Backend', zh: '后端与自动化' },
    relatedRooms: ['order-flow', 'analytics'],
    items: [
      'Node.js (Express)',
      'Python (FastAPI)',
      'REST APIs',
      'Background Jobs',
      'Automation',
    ],
  },
  {
    id: 'data',
    title: { en: 'Data & Storage', zh: '数据与存储' },
    relatedRooms: ['order-flow', 'analytics'],
    items: [
      'PostgreSQL',
      'SQLite',
      'DuckDB',
      'Prisma',
      'MongoDB',
      'S3 / R2 Storage',
    ],
  },
  {
    id: 'ai',
    title: { en: 'AI & Integrations', zh: 'AI 与支付集成' },
    relatedRooms: ['ai-rag', 'order-flow'],
    items: [
      'OpenAI API',
      'Claude API',
      'Claude Agent SDK',
      'MCP',
      'Prompt Engineering',
      'RAG',
      'AI Agents',
      'Stripe Checkout',
      'Stripe Webhooks',
    ],
  },
  {
    id: 'delivery',
    title: { en: 'Testing & CI', zh: '测试与交付' },
    relatedRooms: ['analytics', 'ai-rag'],
    items: [
      'Vitest',
      'Playwright',
      'pytest',
      'Docker',
      'GitHub Actions CI',
      'oxlint / Biome',
      'ESLint / Ruff',
    ],
  },
]

export const PROJECTS: ProjectRoomData[] = [
  {
    id: 'ai-rag',
    side: 'left',
    shortTitle: { en: 'AI & RAG', zh: 'AI & RAG' },
    title: {
      en: 'AI Agent & RAG Chat Apps',
      zh: 'AI 智能体与 RAG 对话应用',
    },
    titleLead: { en: 'AI Agent &', zh: 'AI 智能体与' },
    titleAccent: { en: 'RAG Chat', zh: 'RAG 对话' },
    tagline: {
      en: 'Streaming chat apps with tool use, MCP, and grounded retrieval.',
      zh: '集成工具调用、MCP 与知识检索的多模型流式对话应用。',
    },
    thesis: {
      en: 'Designed around one typed streaming contract so swapping models, adding MCP tools, and grounding citations never break the chat UI.',
      zh: '围绕统一强类型流式契约构建，让切换模型厂商、扩展 MCP 工具与引用溯源始终保持界面稳定。',
    },
    category: { en: 'Work · 01', zh: '项目 · 01' },
    role: { en: 'Full-Stack', zh: '全栈开发' },
    problem: {
      en: 'Raw LLM wrappers stall on blank screens, hallucinate without domain context, and lock you into one provider.',
      zh: '简单套壳 LLM 响应慢、缺少业务知识易幻觉，且难以跨模型厂商切换。',
    },
    solution: {
      en: 'Multi-provider Next.js apps unifying OpenAI and Claude with streaming UI, MCP tool calls, and RAG.',
      zh: '基于 Next.js 统一接入 OpenAI 与 Claude，结合流式界面、MCP 工具调用与 RAG 检索。',
    },
    built: [
      {
        lead: { en: 'Unified provider layer.', zh: '统一多模型后端。' },
        rest: {
          en: 'Swaps OpenAI and Claude models behind one typed streaming contract.',
          zh: '同一流式事件协议平滑切换 OpenAI 与 Claude。',
        },
      },
      {
        lead: { en: 'Grounded RAG + MCP tools.', zh: 'RAG 检索与 MCP 工具。' },
        rest: {
          en: 'Injects retrieved context and executes structured agent tools via Claude Agent SDK.',
          zh: '注入检索片段并通过 Claude Agent SDK 安全调用外部工具。',
        },
      },
      {
        lead: { en: 'Responsive streaming UX.', zh: '流畅流式体验。' },
        rest: {
          en: 'Token-by-token React rendering with visible tool states and clean fallbacks.',
          zh: '逐字流式渲染，清晰呈现工具执行状态与异常降级。',
        },
      },
    ],
    craft: [
      {
        lead: { en: 'Strict schemas at boundaries.', zh: '严格边界校验。' },
        rest: {
          en: 'Typed tool inputs and structured outputs keep agent runs predictable.',
          zh: '强类型工具参数与结构化输出保证调用可控。',
        },
      },
      {
        lead: { en: 'Fast keyboard flow.', zh: '快捷键盘交互。' },
        rest: {
          en: 'Accessible Tailwind CSS chat layouts built for real daily use.',
          zh: '兼顾无障碍与高频输入场景的响应式界面。',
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
    accentHex: '#35536B',
  },
  {
    id: 'order-flow',
    side: 'left',
    shortTitle: { en: 'Order Flow', zh: '订单流程' },
    title: {
      en: 'Multimodal Order Automation',
      zh: '多模态订单自动化平台',
    },
    titleLead: { en: 'Multimodal', zh: '多模态' },
    titleAccent: { en: 'Order Flow', zh: '订单自动化' },
    tagline: {
      en: 'Text, voice notes, and PDFs turned into structured orders.',
      zh: '文本、语音与图片/PDF 自动转化为结构化审核订单。',
    },
    thesis: {
      en: 'Every messy message, voice memo, or scanned PDF lands in one auditable PostgreSQL review queue with its original attachment linked.',
      zh: '所有零散文本、语音备忘与扫描 PDF 统一汇入可审计的 PostgreSQL 审核队列，并始终关联原始附件。',
    },
    category: { en: 'Work · 02', zh: '项目 · 02' },
    role: { en: 'Full-Stack', zh: '全栈开发' },
    problem: {
      en: 'Orders arrive as messy texts, voice memos, photos, and PDFs — manual entry is slow and error-prone.',
      zh: '订单散落在自由文本、语音、拍照与 PDF 中，手工抄录耗时长且易出错。',
    },
    solution: {
      en: 'A Next.js, Node.js, and PostgreSQL pipeline that ingests every format into a fast human review queue.',
      zh: '用 Next.js、Node.js 与 PostgreSQL 自动解析多模态单据并汇入高效人工复核台。',
    },
    built: [
      {
        lead: { en: 'One schema for all inputs.', zh: '多源统一建模。' },
        rest: {
          en: 'Normalizes plain text, voice-to-text, images, and PDFs into typed line items.',
          zh: '统一处理文本、语音转写、图片与 PDF 为标准订单项。',
        },
      },
      {
        lead: { en: 'PostgreSQL + Prisma audit trail.', zh: 'Prisma 全链路留痕。' },
        rest: {
          en: 'Tracks extraction state, raw S3/R2 originals, and idempotent retries.',
          zh: '关联 S3/R2 原始附件，完整记录解析状态与幂等重试。',
        },
      },
      {
        lead: { en: 'Side-by-side review UI.', zh: '原件对照审核台。' },
        rest: {
          en: 'Flags uncertain fields so operators confirm instead of re-typing.',
          zh: '自动高亮低置信度字段，让审核人员秒级核验。',
        },
      },
    ],
    craft: [
      {
        lead: { en: 'Async background jobs.', zh: '异步后台解析。' },
        rest: {
          en: 'Keeps uploads instant while heavy OCR and transcription finish safely.',
          zh: '上传即时响应，耗时转写与提取交由后台稳定执行。',
        },
      },
      {
        lead: { en: 'Zero lost originals.', zh: '原件可追溯。' },
        rest: {
          en: 'Every structured order links straight back to its source message or file.',
          zh: '每条结构化记录均可一键回溯原始消息或单据。',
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
    accentHex: '#2D6A58',
  },
  {
    id: 'analytics',
    side: 'right',
    shortTitle: { en: 'Analytics', zh: '数据分析' },
    title: {
      en: 'Analytics & Workflow Systems',
      zh: '全栈数据分析与流程系统',
    },
    titleLead: { en: 'Analytics &', zh: '全栈数据与' },
    titleAccent: { en: 'Workflows', zh: '流程系统' },
    tagline: {
      en: 'React dashboards powered by FastAPI, SQL pipelines, and CI.',
      zh: 'React 前端搭配 FastAPI、SQL 定时管道与全链路测试。',
    },
    thesis: {
      en: 'Built so scheduled SQL and DuckDB rollups replace manual spreadsheets—with pytest, Vitest, and Playwright guarding every release.',
      zh: '用定时 SQL 与 DuckDB 聚合管道替代手工报表，并由 pytest、Vitest 与 Playwright 持续守护每次发布。',
    },
    category: { en: 'Work · 03', zh: '项目 · 03' },
    role: { en: 'Full-Stack', zh: '全栈开发' },
    problem: {
      en: 'Manual spreadsheets go stale fast and break silently whenever upstream operational data shifts.',
      zh: '手工表格数据滞后，上游字段变动时往往在无察觉中出错。',
    },
    solution: {
      en: 'Scheduled SQL/DuckDB pipelines behind typed Python FastAPI endpoints and tested React views.',
      zh: '定时 SQL / DuckDB 管道驱动强类型 FastAPI 接口与自动化测试护航的 React 面板。',
    },
    built: [
      {
        lead: { en: 'FastAPI + SQL rollups.', zh: 'FastAPI 与 SQL 聚合。' },
        rest: {
          en: 'Combines PostgreSQL, SQLite, and DuckDB for fast filtered queries.',
          zh: '按场景组合 PostgreSQL、SQLite 与 DuckDB 实现高速查询。',
        },
      },
      {
        lead: { en: 'Scheduled data jobs.', zh: '定时数据管道。' },
        rest: {
          en: 'Automated ingestion keeps operational metrics current without exports.',
          zh: '自动拉取清洗，彻底告别手动导出报表。',
        },
      },
      {
        lead: { en: 'Full test pyramid in CI.', zh: '多层自动化测试。' },
        rest: {
          en: 'pytest, Vitest, and Playwright run on every push via GitHub Actions.',
          zh: '每次提交自动运行 pytest、Vitest 与 Playwright 校验。',
        },
      },
    ],
    craft: [
      {
        lead: { en: 'Containerized builds.', zh: '容器化一致交付。' },
        rest: {
          en: 'Docker + strict linting keep Python and TypeScript services aligned.',
          zh: 'Docker 与严格静态检查保证前后端环境一致。',
        },
      },
      {
        lead: { en: 'Scannable workflow UI.', zh: '高效率数据视图。' },
        rest: {
          en: 'Responsive React/Next.js tables built around real team decisions.',
          zh: '围绕日常业务筛选与决策打造的轻量交互面板。',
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
    accentHex: '#9C7838',
  },
]

export const ROOMS: RoomMeta[] = [
  {
    id: 'about',
    side: 'top',
    label: { en: 'About', zh: '关于' },
    previewSub: {
      en: 'Hong Kong (UTC+8) · Remote Full-Stack',
      zh: '香港 (UTC+8) · 远程全栈开发',
    },
    accentHex: '#35536B',
  },
  {
    id: 'stack',
    side: 'bottom',
    label: { en: 'Tech Stack', zh: '技术栈' },
    previewSub: {
      en: 'TS · React · Next.js · Node · FastAPI · AI',
      zh: 'TS · React · Next.js · Node · FastAPI · AI',
    },
    accentHex: '#2D6A58',
  },
  {
    id: 'ai-rag',
    side: 'left',
    label: PROJECTS[0].shortTitle,
    previewSub: PROJECTS[0].tagline,
    accentHex: PROJECTS[0].accentHex,
  },
  {
    id: 'order-flow',
    side: 'left',
    label: PROJECTS[1].shortTitle,
    previewSub: PROJECTS[1].tagline,
    accentHex: PROJECTS[1].accentHex,
  },
  {
    id: 'analytics',
    side: 'right',
    label: PROJECTS[2].shortTitle,
    previewSub: PROJECTS[2].tagline,
    accentHex: PROJECTS[2].accentHex,
  },
]

export function t(copy: BilingualText, lang: Lang): string {
  return copy[lang]
}

export function getProjectById(id: RoomId): ProjectRoomData | undefined {
  return PROJECTS.find((project) => project.id === id)
}

export function getRoomById(id: RoomId): RoomMeta {
  return ROOMS.find((room) => room.id === id) ?? ROOMS[0]
}
