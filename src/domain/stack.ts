import type { KeycapSpec, StackCategory } from './types'

export const STACK_CATEGORIES: readonly StackCategory[] = [
  {
    id: 'frontend',
    title: { en: 'Frontend', zh: '前端与客户端' },
    dotTone: 'steel',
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
    dotTone: 'jade',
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
    dotTone: 'brass',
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
    dotTone: 'terracotta',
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
    dotTone: 'jade',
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

export const SWITCH_KEYCAPS: readonly KeycapSpec[] = [
  {
    id: 'ts',
    label: 'TS',
    toyTone: 'ivory',
    emblemTone: 't-porcelain',
    categories: ['frontend', 'backend'],
  },
  {
    id: 'ui',
    label: 'UI',
    toyTone: 'sage',
    emblemTone: 't-celadon',
    categories: ['frontend'],
  },
  {
    id: 'api',
    label: 'API',
    toyTone: 'slate',
    emblemTone: 't-slate',
    categories: ['backend', 'data'],
  },
  {
    id: 'ai',
    label: 'AI',
    toyTone: 'terracotta',
    emblemTone: 't-terracotta',
    categories: ['ai', 'delivery'],
  },
]
