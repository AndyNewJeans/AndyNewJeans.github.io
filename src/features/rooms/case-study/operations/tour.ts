import type { ProductTour } from '../tour/types'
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
  closingTitle: { en: 'How the two versions stay separate', zh: '为什么保留两份日报' },
  screens: [
    {
      id: 'overview',
      label: { en: 'Overview', zh: '概览' },
      src: reconciliation,
      width: 1635,
      height: 1266,
      detail: [1260, 495],
      title: { en: 'The extra HK$280 was in Visa payments', zh: '多出的 280 港元来自 Visa 收款' },
      description: {
        en: 'Willow Kitchen reported HK$4,620 in Visa payments. The card settlement showed HK$4,900. Filtering for differences narrows the report to two rows, Visa and total sales. All figures and documents in this tour are synthetic.',
        zh: 'Willow Kitchen 填报的 Visa 收款是 4,620 港元，结算记录却是 4,900 港元。选择「只看差异」，整张日报只剩 Visa 和当天营业额两行。导览中的数据和单据均为模拟资料。',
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
      title: { en: 'Closing time at Willow Kitchen', zh: 'Willow Kitchen 打烊了' },
      description: {
        en: 'Mina enters HK$4,620 for Visa on her phone. She also attaches a HK$268 receipt for rice and vegetables to the kitchen expense, so the reviewer can check it later.',
        zh: 'Mina 在手机上填入 Visa 收款 4,620 港元，把购买米和蔬菜的 268 港元收据附在厨房支出里，方便会计核对。',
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
      title: { en: 'The Wi-Fi drops before the last entry', zh: '最后一笔还没填，网络断了' },
      description: {
        en: 'Mina records a HK$4,832 bank deposit in the open tab. The phone saves her draft locally. When the connection returns, the queued edit syncs and she checks the totals before submitting.',
        zh: 'Mina 在已打开的页面里继续填写银行存款 4,832 港元，手机会在本地保存草稿。恢复联网后，改动自动同步，她核对合计后再送审。',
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
      title: { en: 'The paper report agrees', zh: '填报数字和纸质原件一致' },
      description: {
        en: 'At the desk, Ellis checks the figures against the closing sheet. Both show HK$4,620 for Visa. Approval preserves that figure so the team can see what changed when the settlement arrived.',
        zh: 'Ellis 在电脑上对照纸质日报，确认两边的 Visa 收款都是 4,620 港元。审批后这笔数字会保留下来，结算记录到齐时就能看出差异。',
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
      title: { en: 'Two branches are ready to export', zh: '两家分店的日报可以导出了' },
      description: {
        en: 'Ellis selects Willow and Harbour while Maple awaits approval. The ZIP includes both versions of each report in one workbook, with each closing sheet and receipt attached just once.',
        zh: 'Maple 还在等审批，Ellis 先选中 Willow 和 Harbour。压缩包里的一份工作簿收录了两家分店各自的两个版本，每张日报原件和收据只需保存一份。',
      },
      alt: {
        en: 'Report history with two verified branches selected for export, both versions chosen and Maple still pending.',
        zh: '报表记录中选中了两家已核实的分店和「两个版本」，Maple 仍待审批。',
      },
    },
  ],
} as const satisfies ProductTour
