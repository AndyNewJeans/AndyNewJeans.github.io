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

export interface CopyTargetDef {
  readonly kind: CopyTargetKind
  readonly value: string
  readonly displayValue: string
  readonly href: string
  readonly external: boolean
  readonly ctaLabel: BilingualText
  readonly subLabel: BilingualText
  readonly successToastTitle: BilingualText
  readonly errorToastTitle: BilingualText
}

export const COPY_TARGET_KINDS = ['github', 'email'] as const satisfies readonly CopyTargetKind[]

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
    en: 'Most of my work is private. I’m happy to walk you through the code and demos in an interview.',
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

export const COPY_TARGETS: Readonly<Record<CopyTargetKind, CopyTargetDef>> = {
  github: {
    kind: 'github',
    value: GITHUB_URL,
    displayValue: GITHUB_DISPLAY_URL,
    href: GITHUB_URL,
    external: true,
    ctaLabel: UI_COPY.githubCta,
    subLabel: { en: GITHUB_HANDLE, zh: GITHUB_HANDLE },
    successToastTitle: UI_COPY.copiedToastTitle,
    errorToastTitle: UI_COPY.copyErrorToastTitle,
  },
  email: {
    kind: 'email',
    value: CONTACT_EMAIL,
    displayValue: CONTACT_EMAIL,
    href: CONTACT_EMAIL_URL,
    external: false,
    ctaLabel: UI_COPY.emailCta,
    subLabel: UI_COPY.emailActionSub,
    successToastTitle: UI_COPY.copiedEmailToastTitle,
    errorToastTitle: UI_COPY.copyEmailErrorToastTitle,
  },
}

export const COPY_TARGET_LIST: readonly CopyTargetDef[] = COPY_TARGET_KINDS.map(
  (kind) => COPY_TARGETS[kind],
)

export const ABOUT_CONTENT: AboutContent = {
  eyebrow: { en: 'About', zh: '关于' },
  headline: { en: 'Andy', zh: 'Andy' },
  role: {
    en: 'Remote Junior Full-Stack Developer',
    zh: '远程初级全栈开发工程师',
  },
  bio: [
    {
      en: 'I’m based in Hong Kong. I build web apps with React and TypeScript, and write the APIs behind them in Node.js and Python.',
      zh: '我住在香港，用 React 和 TypeScript 做网页应用，用 Node.js 和 Python 写背后的 API。',
    },
    {
      en: 'I like building tools for the fiddly parts of a job, like checking a chatbot’s sources or turning a voice note into an order. I work with remote teams and write tests as I go.',
      zh: '我喜欢用小工具解决工作里的麻烦事，比如核对 AI 回答的出处，或把一条语音消息整理成订单。我习惯远程协作，边开发边写测试。',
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
    en: 'My toolkit',
    zh: '我的工具箱',
  },
  line: {
    en: 'I use React for interfaces, Node.js and Python for APIs, and Playwright to test the whole app.',
    zh: '我用 React 做界面，用 Node.js 和 Python 写接口，再用 Playwright 测试整个应用。',
  },
  close: {
    en: 'Close toolkit details',
    zh: '关闭工具详情',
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
