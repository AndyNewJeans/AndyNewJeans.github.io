import { ABOUT_CONTENT, STACK_COPY } from './copy'
import { STACK_CATEGORIES, SWITCH_KEYCAPS } from './stack'
import type { ProjectRoomDef, RoomDef, RoomId } from './types'

// Canonical room order driving BOTH DOM focus/Tab order and docked strip slot order.
export const ROOM_IDS = ['about', 'ai-rag', 'order-flow', 'analytics', 'stack'] as const satisfies readonly RoomId[]

export const ROOM_REGISTRY: Record<RoomId, RoomDef> = {
  about: {
    id: 'about',
    kind: 'about',
    side: 'top',
    label: { en: 'About', zh: '关于' },
    previewEyebrow: { en: 'Profile', zh: '个人简介' },
    previewSub: {
      en: 'Hong Kong (UTC+8) · Remote Full-Stack',
      zh: '香港 (UTC+8) · 远程全栈开发',
    },
    accentHex: '#35536B',
    toy: {
      wideShape: { w: 132, h: 132, radius: 9999 },
      compactShape: { w: 92, h: 92, radius: 9999 },
      wideAnchor: [0.16, 0.24],
      compactAnchor: [0.27, 0.17],
      driftPhase: 0.3,
      driftSpeed: 0.56,
      opticsPreset: 'dome',
      blur: 0.3,
      tint: { light: 0.07, dark: 0.14 },
      isDome: true,
      hasLoupeLug: false,
    },
    content: ABOUT_CONTENT,
  },
  'ai-rag': {
    id: 'ai-rag',
    kind: 'project',
    side: 'left',
    label: { en: 'AI & RAG', zh: 'AI & RAG' },
    previewEyebrow: { en: 'Selected Work', zh: '代表项目' },
    previewSub: {
      en: 'Streaming chat apps with tool use, MCP, and grounded retrieval.',
      zh: '集成工具调用、MCP 与知识检索的多模型流式对话应用。',
    },
    accentHex: '#35536B',
    toy: {
      wideShape: { w: 126, h: 126, radius: 9999 },
      compactShape: { w: 90, h: 90, radius: 9999 },
      wideAnchor: [0.22, 0.74],
      compactAnchor: [0.25, 0.65],
      driftPhase: 2.6,
      driftSpeed: 0.84,
      opticsPreset: 'loupe',
      blur: 0.08,
      tint: { light: 0.04, dark: 0.04 },
      isDome: true,
      hasLoupeLug: true,
      clarityAura: { idleAlpha: 0.26, scale: 0.92 },
    },
    content: {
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
    },
  },
  'order-flow': {
    id: 'order-flow',
    kind: 'project',
    side: 'left',
    label: { en: 'Order Flow', zh: '订单流程' },
    previewEyebrow: { en: 'Selected Work', zh: '代表项目' },
    previewSub: {
      en: 'Text, voice notes, and PDFs turned into structured orders.',
      zh: '文本、语音与图片/PDF 自动转化为结构化审核订单。',
    },
    accentHex: '#2D6A58',
    toy: {
      wideShape: { w: 122, h: 146, radius: 20 },
      compactShape: { w: 86, h: 104, radius: 14 },
      wideAnchor: [0.5, 0.77],
      compactAnchor: [0.75, 0.65],
      driftPhase: 3.75,
      driftSpeed: 0.56,
      opticsPreset: 'paperweight',
      blur: 0.16,
      tint: { light: 0.05, dark: 0.1 },
      isDome: false,
      hasLoupeLug: false,
    },
    content: {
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
    },
  },
  analytics: {
    id: 'analytics',
    kind: 'project',
    side: 'right',
    label: { en: 'Analytics', zh: '数据分析' },
    previewEyebrow: { en: 'Selected Work', zh: '代表项目' },
    previewSub: {
      en: 'React dashboards powered by FastAPI, SQL pipelines, and CI.',
      zh: 'React 前端搭配 FastAPI、SQL 定时管道与全链路测试。',
    },
    accentHex: '#9C7838',
    toy: {
      wideShape: { w: 146, h: 118, radius: 26 },
      compactShape: { w: 106, h: 84, radius: 20 },
      wideAnchor: [0.78, 0.74],
      compactAnchor: [0.5, 0.85],
      driftPhase: 4.9,
      driftSpeed: 0.7,
      opticsPreset: 'block',
      blur: 0.3,
      tint: { light: 0.07, dark: 0.14 },
      isDome: false,
      hasLoupeLug: false,
    },
    content: {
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
    },
  },
  stack: {
    id: 'stack',
    kind: 'stack',
    side: 'bottom',
    label: { en: 'Tech Stack', zh: '技术栈' },
    previewEyebrow: { en: 'Capabilities', zh: '工程能力' },
    previewSub: {
      en: 'TS · React · Next.js · Node · FastAPI · AI',
      zh: 'TS · React · Next.js · Node · FastAPI · AI',
    },
    accentHex: '#2D6A58',
    toy: {
      wideShape: { w: 152, h: 114, radius: 22 },
      compactShape: { w: 108, h: 82, radius: 18 },
      wideAnchor: [0.84, 0.24],
      compactAnchor: [0.73, 0.17],
      driftPhase: 1.45,
      driftSpeed: 0.7,
      opticsPreset: 'block',
      blur: 0.3,
      tint: { light: 0.07, dark: 0.14 },
      isDome: false,
      hasLoupeLug: false,
    },
    content: {
      title: STACK_COPY.title,
      line: STACK_COPY.line,
      categories: STACK_CATEGORIES,
      keycaps: SWITCH_KEYCAPS,
    },
  },
}

export const ROOM_LIST: readonly RoomDef[] = ROOM_IDS.map((id) => ROOM_REGISTRY[id])

export function isRoomId(value: string): value is RoomId {
  return Object.prototype.hasOwnProperty.call(ROOM_REGISTRY, value)
}

export function getRoom(id: RoomId): RoomDef {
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
