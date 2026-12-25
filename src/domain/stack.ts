import type { StackCategory } from './types'

export const STACK_CATEGORIES: readonly StackCategory[] = [
  {
    id: 'frontend',
    title: { en: 'Frontend', zh: '前端与客户端' },
    items: [
      'TypeScript',
      'JavaScript',
      'React',
      'Next.js (App Router)',
      'Vue.js',
      'Tailwind CSS',
      'Accessible UI',
      'PWA',
      'Serwist / Workbox',
    ],
  },
  {
    id: 'backend',
    title: { en: 'Backend', zh: '后端与自动化' },
    items: [
      'Node.js (Express)',
      'Python (FastAPI)',
      'Typed REST APIs',
      'Background Jobs',
      'Automation',
    ],
  },
  {
    id: 'data',
    title: { en: 'Data & Storage', zh: '数据与存储' },
    items: [
      'PostgreSQL',
      'SQLite',
      'DuckDB',
      'Prisma',
      'Drizzle ORM',
      'MongoDB',
      'MinIO',
      'S3 / R2 Storage',
    ],
  },
  {
    id: 'ai',
    title: { en: 'AI & Integrations', zh: 'AI 与集成' },
    items: [
      'AI Agents',
      'Tool Calling',
      'Document Retrieval',
      'MCP',
      'Conversation Memory',
      'Webhooks',
      'Time-Series Forecasting',
      'Anomaly Detection',
    ],
  },
  {
    id: 'delivery',
    title: { en: 'Testing & CI', zh: '测试与交付' },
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
