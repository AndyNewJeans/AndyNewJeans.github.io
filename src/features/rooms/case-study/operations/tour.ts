import type { ProductTour } from '../tour/types'
import { DaybookStory } from './DaybookStory'
import { DaybookCover } from './DaybookCover'
import icon from './images/icon.svg'
import reconciliation from './images/reconciliation.webp'
import entry from './images/entry.webp'
import offline from './images/offline.webp'
import review from './images/review.webp'
import history from './images/history.webp'

export const daybook = {
  icon,
  Cover: DaybookCover,
  Story: DaybookStory,
  chapters: [
    { id: 'entry', label: { en: 'Entry', zh: '填报' } },
    { id: 'offline', label: { en: 'Offline', zh: '离线' } },
    { id: 'review', label: { en: 'Review', zh: '审核' } },
    { id: 'export', label: { en: 'Export', zh: '导出' } },
    { id: 'details', label: { en: 'Notes', zh: '回顾' } },
  ],
  intro: {
    platform: { en: 'Mobile & desktop web', zh: '手机及桌面网页' },
    problem: {
      en: 'Restaurants sign off on daily sales before the final card totals arrive.',
      zh: '餐厅打烊时要交营业日报，但刷卡结算记录还没到。',
    },
    solution: {
      en: 'Keep the approved report and show only what changed after settlement.',
      zh: '保留当晚签过字的日报，让会计一眼看出哪些数字变了。',
    },
  },
  screens: [
    {
      id: 'overview',
      label: { en: 'Overview', zh: '概览' },
      src: reconciliation,
      width: 1635,
      height: 1266,
      detail: [1260, 495],
      title: { en: 'Filter for differences', zh: '只看差异' },
      description: {
        en: 'Visa rises from HK$4,620 to HK$4,900 in this sample. The filter shows just the two rows affected by the HK$280 adjustment.',
        zh: '示例中 Visa 收款从 4,620 港元变成了 4,900 港元。「只看差异」列出这 280 港元影响的两行。',
      },
      alt: {
        en: 'Approved and verified sales side by side, with Visa rising by HK$280 and total sales increasing from HK$24,960 to HK$25,240.',
        zh: '对照已审批和已核实的日报，Visa 收款增加 280 港元，营业额从 24,960 增至 25,240 港元。',
      },
    },
    {
      id: 'entry',
      label: { en: 'Entry', zh: '填报' },
      src: entry,
      width: 1620,
      height: 1215,
      detail: [458, 420],
      title: { en: 'Sales and receipts on one phone', zh: '手机录入与单据' },
      description: {
        en: 'The keypad shows the selected field and amount. The attachment viewer opens the receipt for a specific expense, shown here as HK$268 in kitchen supplies.',
        zh: '数字键盘上方显示当前栏位和金额。点击支出的附件即可核对收据，示例中是一笔 268 港元的厨房用品支出。',
      },
      alt: {
        en: 'Mobile keypad with Visa selected and the receipt attached to the kitchen expense.',
        zh: '手机数字键盘选中了 Visa 一栏，旁边是厨房支出的收据。',
      },
    },
    {
      id: 'offline',
      label: { en: 'Offline', zh: '离线' },
      src: offline,
      width: 1620,
      height: 1215,
      detail: [1120, 335],
      title: { en: 'A draft that works offline', zh: '离线草稿与自动同步' },
      description: {
        en: 'The phone keeps edits to an open report locally, including the HK$4,832 deposit in this sample. Once the draft syncs, staff can check the totals and submit.',
        zh: '断网时，手机会在本地保存已打开的日报，包括示例中 4,832 港元的银行存款。恢复联网并同步后即可核对合计、送审。',
      },
      alt: {
        en: 'Offline notice beside the final submission check showing HK$24,960 in sales and HK$1,500 left in the till.',
        zh: '离线提示和联网后的送审前检查，营业额为 24,960 港元，结余现金为 1,500 港元。',
      },
    },
    {
      id: 'review',
      label: { en: 'Review', zh: '审核' },
      src: review,
      width: 1980,
      height: 1269,
      detail: [1650, 413],
      title: { en: 'Check the paper report side by side', zh: '对照纸质原件审核' },
      description: {
        en: 'The original is visible alongside the payment breakdown. Both show HK$4,620 for Visa. Approval keeps a snapshot of the submitted figures.',
        zh: '原件照片和收款明细并排显示。示例中两边的 Visa 收款都是 4,620 港元，审批后系统会保留这份日报。',
      },
      alt: {
        en: 'A desktop approval checklist with the original closing sheet visible alongside the payment breakdown.',
        zh: '电脑上的审核清单，收款明细和日报原件并排显示。',
      },
    },
    {
      id: 'export',
      label: { en: 'Export', zh: '导出' },
      src: history,
      width: 1785,
      height: 1056,
      detail: [1276, 490],
      title: { en: 'Export both versions together', zh: '合并导出两版日报' },
      description: {
        en: 'Reports from two verified branches go into one workbook. The ZIP contains the approved and verified figures plus one copy of each attachment.',
        zh: '两家分店的日报合并到同一份工作簿中。压缩包保留两种版本的数字，每张原件和收据只附一份。',
      },
      alt: {
        en: 'Report history with two verified branches selected and a pending branch left unchecked.',
        zh: '报表记录中选中了两家已核实的分店，待审批的分店未选中。',
      },
    },
  ],
} as const satisfies ProductTour
