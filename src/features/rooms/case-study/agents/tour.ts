import type { StoryProps, TourData } from '../tour/types'
import icon from './images/icon.svg?no-inline'
import files from './images/files.webp'
import project from './images/project.webp'
import citation from './images/citation.webp'
import brief from './images/brief.webp'
import approval from './images/approval.webp'
import runs from './images/runs.webp'

export const footnoteImages = {
  citation: { src: citation, width: 1440, height: 900 },
  files: { src: files, width: 1440, height: 900 },
  project: { src: project, width: 1440, height: 900 },
  brief: { src: brief, width: 1440, height: 900 },
  approval: { src: approval, width: 1440, height: 900 },
  runs: { src: runs, width: 1440, height: 900 },
} as const

export const footnote = {
  icon,
  chapters: [
    { id: 'files', label: { en: 'Files', zh: '文件' } },
    { id: 'sources', label: { en: 'Sources', zh: '出处' } },
    { id: 'review', label: { en: 'Review', zh: '审核' } },
    { id: 'runs', label: { en: 'History', zh: '记录' } },
    { id: 'details', label: { en: 'Notes', zh: '回顾' } },
  ],
  intro: {
    platform: { en: 'Self-hosted web app', zh: '自托管网页应用' },
    problem: {
      en: 'An AI answer can sound right even when it quotes an old version of a file.',
      zh: 'AI 引用了旧版文件，给出的答案却可能听起来很有道理。',
    },
    solution: {
      en: 'Open the exact passage beside the answer so you can check both at once.',
      zh: '点一下引用，原文就出现在回答旁边，方便逐句核对。',
    },
  },
  screens: [
    {
      id: 'overview',
      ...footnoteImages.citation,
      detail: [1153, 438],
      title: { en: 'Clause 3.3, page one', zh: '第一页，第 3.3 条' },
      description: {
        en: 'The answer cites both PDFs. Source 1 opens Revision B at the line that calls for 14 calendar days’ notice.',
        zh: '答案引用了两份 PDF。点开引用 1，B 版就会定位到要求提前 14 个日历日通知的条款。',
      },
      alt: {
        en: 'The chat compares two specifications. The PDF on the right highlights the new inspection notice period.',
        zh: '左侧对话比较两版规格书，右侧 PDF 标出新的检查通知期限。',
      },
    },
    {
      id: 'files',
      ...footnoteImages.files,
      detail: [481, 568],
      title: { en: 'Two editions of the same specification', zh: '同一份规格书的两个版本' },
      description: {
        en: 'The project keeps both PDFs alongside the cost spreadsheet and the meeting notes.',
        zh: '项目里同时保留了两版 PDF、费用表和会议记录。',
      },
      alt: {
        en: 'Project files with Revision A and Revision B on adjacent rows.',
        zh: '项目文件列表中，A 版和 B 版 PDF 相邻排列。',
      },
    },
    {
      id: 'project',
      ...footnoteImages.project,
      detail: [872, 399],
      title: { en: 'Compare two files', zh: '比较两份文件' },
      description: {
        en: 'A shortcut under the message box starts a comparison. The same page lists pending reviews and recent conversations.',
        zh: '输入框下方有文件比较的快捷入口。待审核的工作和最近的对话也在这一页。',
      },
      alt: {
        en: 'Project home with a comparison shortcut, two items awaiting review and private and shared chats.',
        zh: '项目首页显示比较入口、两项待审核工作，以及私人和共享对话。',
      },
    },
    {
      id: 'drafts',
      ...footnoteImages.brief,
      detail: [1153, 451],
      title: { en: 'From the chat to a Word brief', zh: '从对话到 Word 简报' },
      description: {
        en: 'The draft lists each clause beside its old and new wording. The sources stay available below the preview.',
        zh: '草稿的表格逐条对照修订前后的要求。预览下方可以查看引用的文件。',
      },
      alt: {
        en: 'One-page Word preview with four changes, an action list and a pending review label.',
        zh: '一页 Word 简报列出四处改动和后续工作，状态为待审核。',
      },
    },
    {
      id: 'review',
      ...footnoteImages.approval,
      detail: [1160, 746],
      title: { en: 'Review before saving', zh: '保存前审核' },
      description: {
        en: 'The reviewer can switch between drafts, check which sections changed and ask for another edit before saving to Project Files.',
        zh: '审核时可以切换两个版本、核对改动的段落，也可以先要求修改，再存入项目文件。',
      },
      alt: {
        en: 'A proposed file, change list and controls to reject, request changes or approve and save.',
        zh: '待审核文件、改动清单，以及拒绝、要求修改和批准保存三个操作。',
      },
    },
    {
      id: 'runs',
      ...footnoteImages.runs,
      detail: [663, 562],
      title: { en: 'A week at a time', zh: '每周的变化' },
      description: {
        en: 'The latest run added one row and changed another. Each result has its own Excel download.',
        zh: '最近一次运行新增一行、修改一行。每次结果都能单独下载为 Excel 文件。',
      },
      alt: {
        en: 'Three weekly results with row changes and Excel download buttons.',
        zh: '三次每周运行的结果，旁边显示行数变化和 Excel 下载按钮。',
      },
    },
  ],
} as const satisfies TourData

export type FootnoteStoryProps = StoryProps<typeof footnote>
