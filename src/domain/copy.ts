import type {
  AboutContent,
  BilingualText,
  CaseSectionSpec,
  Lang,
} from './types'

export const GITHUB_URL = 'https://github.com/AndyNewJeans'
export const GITHUB_HANDLE = '@AndyNewJeans'
export const GITHUB_DISPLAY_URL = 'github.com/AndyNewJeans'
export const CONTACT_EMAIL = 'andy.chianghotin@gmail.com'
export const CONTACT_EMAIL_URL = `mailto:${CONTACT_EMAIL}`

export type CopyTargetKind = 'github' | 'email'

export function t(text: BilingualText, lang: Lang): string {
  return text[lang]
}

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
  stageNavAria: {
    en: 'Portfolio rooms navigation',
    zh: '作品集空间导航',
  },
  privacyNote: {
    en: 'Most production repos are private — happy to walk through architecture and demos in interviews.',
    zh: '多数生产仓库为私有，欢迎在面试中演示系统架构与实现细节。',
  },
  githubCta: {
    en: 'GitHub',
    zh: 'GitHub',
  },
  emailCta: {
    en: 'Email',
    zh: '邮箱',
  },
  emailActionSub: {
    en: 'Send a message',
    zh: '发送邮件',
  },
  copy: {
    en: 'Copy',
    zh: '复制',
  },
  copying: {
    en: 'Copying',
    zh: '复制中',
  },
  copied: {
    en: 'Copied',
    zh: '已复制',
  },
  copyFailed: {
    en: 'Copy failed',
    zh: '复制失败',
  },
  copiedToastTitle: {
    en: 'GitHub URL copied',
    zh: '已复制 GitHub 链接',
  },
  copyErrorToastTitle: {
    en: 'Unable to copy GitHub URL',
    zh: '无法复制 GitHub 链接',
  },
  copiedEmailToastTitle: {
    en: 'Email copied',
    zh: '已复制邮箱',
  },
  copyEmailErrorToastTitle: {
    en: 'Unable to copy email',
    zh: '无法复制邮箱',
  },
  nextRoom: {
    en: 'Next',
    zh: '下一项',
  },
} as const satisfies Record<string, BilingualText>

export const ABOUT_CONTENT: AboutContent = {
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
  ],
}

export const ABOUT_COPY = {
  clockAria: {
    en: 'Hong Kong local time',
    zh: '香港时区',
  },
  clockPeriod: {
    en: 'Hong Kong · UTC+8',
    zh: '中国香港 · UTC+8',
  },
  linksHeading: {
    en: 'Contact & details',
    zh: '联系与概况',
  },
  trilingualLabel: {
    en: 'Trilingual',
    zh: '三语沟通',
  },
  trilingualValue: {
    en: 'EN · ZH · YUE',
    zh: '英 · 普 · 粤',
  },
  locationLabel: {
    en: 'Hong Kong',
    zh: '中国香港',
  },
  locationValue: {
    en: 'UTC+8',
    zh: 'UTC+8',
  },
  availabilityLabel: {
    en: 'Open to remote roles',
    zh: '开放全远程机会',
  },
  availabilityValue: {
    en: 'Junior Full-Stack · TypeScript / React / Node / Python / AI',
    zh: '初级全栈 · TypeScript / React / Node / Python / AI',
  },
} as const satisfies Record<string, BilingualText>

export const STACK_COPY = {
  title: {
    en: 'Tools I ship with.',
    zh: '常用技术栈。',
  },
  line: {
    en: 'Production tools across frontend, backend, data, AI workflows, and CI.',
    zh: '覆盖前端、后端、数据层、AI 工作流与自动测试。',
  },
  filterAria: {
    en: 'Filter stack by switch key',
    zh: '按键筛选技术栈',
  },
  usedIn: {
    en: 'In',
    zh: '应用',
  },
} as const satisfies Record<string, BilingualText>

export const CASE_SECTIONS: readonly CaseSectionSpec[] = [
  { id: 'overview', label: { en: 'Overview', zh: '概览' } },
  { id: 'problem', label: { en: 'Problem', zh: '问题' } },
  { id: 'details', label: { en: 'Built', zh: '实现' } },
]

export const CASE_COPY = {
  railAria: {
    en: 'Case study sections',
    zh: '章节导航',
  },
  roleLabel: {
    en: 'Role',
    zh: '角色',
  },
  stackLabel: {
    en: 'Stack',
    zh: '技术栈',
  },
  codeLabel: {
    en: 'Code',
    zh: '代码',
  },
  codeValue: {
    en: 'Private · Interview demo',
    zh: '私有 · 面试演示',
  },
  problemHeading: {
    en: 'Problem',
    zh: '问题',
  },
  solutionHeading: {
    en: 'Solution',
    zh: '方案',
  },
  builtHeading: {
    en: 'What I built',
    zh: '核心实现',
  },
  craftHeading: {
    en: 'How it holds up',
    zh: '工程细节',
  },
} as const satisfies Record<string, BilingualText>
