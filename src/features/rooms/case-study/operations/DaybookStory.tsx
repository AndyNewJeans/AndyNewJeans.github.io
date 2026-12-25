import type { StoryProps } from '../tour/types'
import { StoryNotes } from '../tour/StoryNotes'
import { Paper, Phone } from './DaybookCover'
import review from './images/review.webp'
import reconciliation from './images/reconciliation.webp'
import history from './images/history.webp'
import folder from './images/folder.svg?no-inline'

const phones = [
  { still: 'keypad', image: 'entry', en: 'Enter sales', zh: '填营业额' },
  { still: 'receipt', image: 'entry', en: 'Attach a receipt', zh: '附上单据' },
  { still: 'offline', image: 'offline', en: 'Save offline', zh: '离线保存' },
  { still: 'submit', image: 'offline', en: 'Check totals', zh: '核对送审' },
] as const

function Closing({ lang, open }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part day-part" data-sec="entry">
      <div data-rise="">
        <h2>{zh ? '键盘上方就是正在填的那一栏。' : 'The field name stays above the keypad.'}</h2>
        <p className="story-prose">{zh
          ? '填日报时，键盘会挡住一部分表格。我把收款方式和金额放在键盘上方，这样不用收起键盘也知道正在填哪一栏。'
          : 'A keypad covers half the form on a small screen. I repeated the payment type and amount just above it so staff can check which field they’re editing.'}</p>
      </div>
      <div className="day-sequence" data-rise="">
        <svg className="day-route" viewBox="0 0 1000 90" fill="none" aria-hidden="true">
          <path d="M115 78Q228 -12 368 71 Q495 -36 627 70Q739 -10 876 73"
            stroke="currentColor" strokeWidth="3.4" strokeDasharray="1 9" strokeLinecap="round"/>
          <g className="day-stub">
            <path d="M-18 -24H18V23L12 19 6 23 0 19 -6 23 -12 19 -18 23Z" fill="#fffcf1" stroke="#bdaf98"/>
            <path d="M-10 -13H10M-10 -6H2" stroke="#1b594c" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M-8 6l5 5 12-13" stroke="#1b705d" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
            <rect x="-8" y="-30" width="16" height="10" rx="1" fill="#ffb641" transform="rotate(-8)"/>
          </g>
        </svg>
        {phones.map(item => (
          <button type="button" aria-haspopup="dialog" key={item.still} onClick={() => open(item.image)}
            aria-label={(zh ? '放大查看' : 'Enlarge ') + item[lang]}>
            <Phone still={item.still} />
            <span className="day-legend">{item[lang]}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function Offline({ lang, open }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part day-part day-last" data-sec="offline">
      <div data-rise="">
        <h2>{zh ? '我让手机先存一份草稿。' : 'I save the draft on the phone first.'}</h2>
        <p className="story-prose">{zh
          ? '断网后，已经打开的日报仍然可以继续填。重新联网时，系统先核对版本号，再同步改动，避免旧草稿覆盖新内容。'
          : 'An open report stays editable offline. When the phone reconnects, Daybook checks the revision number before syncing so an older draft can’t overwrite a newer one.'}</p>
      </div>
      <button type="button" aria-haspopup="dialog" onClick={() => open('offline')} className="day-final-entry"
        data-rise="" aria-label={zh ? '查看离线草稿和送审前检查' : 'View the offline draft and submission check'}>
        <span className="day-last-slip" aria-hidden="true">
          <Paper/>
          <svg viewBox="0 0 130 47" fill="none">
            <path pathLength="1" d="M106 8C71 1 15 6 7 23S36 45 91 39C128 35 140 14 97 9" />
          </svg>
        </span>
        <span className="day-final-note">{zh ? '离线录入的存款' : 'A deposit entered offline'}</span>
      </button>
    </section>
  )
}

function Approval({ lang, open }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part day-part" data-sec="review">
      <div data-rise="">
        <h2>{zh ? '原件就在收款明细旁边。' : 'The original stays in view.'}</h2>
        <p className="story-prose">{zh
          ? '把纸质日报和收款明细放在同一屏，会计就不用来回切换窗口。审批后，系统会保留门店提交的原始数字。'
          : 'I put the photo of the closing sheet beside the payment breakdown. Accounting can check each figure without switching windows. Approval preserves the figures the branch submitted.'}</p>
      </div>
      <button className="story-shot day-approval" type="button" aria-haspopup="dialog" data-rise=""
        aria-label={zh ? '放大查看审核' : 'Enlarge the approval screen'} onClick={() => open('review')}>
        <img alt="" src={review} width="1980" height="1269" loading="lazy" />
        <svg viewBox="0 0 990 634.5" aria-hidden="true" fill="none">
          <path pathLength="1" d="M363 412C303 407 290 450 345 451S390 414 352 413" />
          <path pathLength="1" className="day-link" d="M387 425 C529 328 641 337 735 285Q808 239 862 237" />
          <path pathLength="1" d="M918 219C879 214 849 239 890 249S957 221 911 221" />
        </svg>
      </button>
      <div className="day-settlement" data-rise="">
        <h2>{zh ? '只看有差异的两行。' : 'I hid the rows that match.'}</h2>
        <p className="story-prose">{zh
          ? '我用 Playwright 定时收集结算记录，再用 FastAPI 生成核实版。这里 Visa 收款多了 280 港元，筛选后只剩 Visa 和营业额两行。'
          : 'Scheduled Playwright jobs collect payment records. FastAPI builds a second report from them. In this example, one Visa adjustment changes just two rows.'}</p>
      </div>
      <button type="button" className="day-diff" data-rise="" aria-haspopup="dialog"
        aria-label={zh ? '查看两份日报的对照' : 'Compare the approved and verified reports'} onClick={() => open('overview')}>
        <span className="day-changes" aria-hidden="true">
          <span>{zh ? '已审批' : 'Approved'}</span>
          <span>{zh ? '已核实' : 'Verified'}</span>
        </span>
        <span className="day-diff-crop">
          <img alt={zh ? 'Visa 从 4,620 增至 4,900，当日营业额从 24,960 增至 25,240。' : 'Visa rises from 4,620 to 4,900. Sales rise from 24,960 to 25,240.'}
              src={reconciliation} width="1635" height="1266" loading="lazy" />
        </span>
        <span className="day-diff-numbers">
          <span>Visa</span><span>4,620</span><strong>4,900</strong>
          <span>{zh ? '营业额' : 'Sales'}</span><span>24,960</span><strong>25,240</strong>
        </span>
        <span className="day-extra" aria-hidden="true">+ HK$280</span>
      </button>
    </section>
  )
}

function ExportReports({ lang, open }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part day-part day-zip" data-sec="export">
      <div data-rise="">
        <h2>{zh ? '两份日报，共用一套单据。' : 'Two versions, one set of receipts.'}</h2>
        <p className="story-prose">{zh
          ? '会计可以先导出已核实的分店日报。工作簿里同时保留审批版和核实版，每张原件和收据只需在压缩包里放一份。'
          : 'Accounting can export the verified branches while others are still pending. The workbook contains both versions of each report. The ZIP includes each attachment once.'}</p>
      </div>
      <button className="day-pack" type="button" aria-haspopup="dialog" data-rise="" onClick={() => open('export')}
        aria-label={zh ? '放大导出选项' : 'View the branch selection and export options'}>
        <span className="day-pick"><img src={history} width="1785" height="1056" loading="lazy" alt="" /></span>
        <img src={folder} className="day-folder" alt="" loading="lazy" width="270" height="232" />
      </button>
    </section>
  )
}

export function DaybookStory(props: StoryProps) {
  const zh = props.lang === 'zh'
  return (
    <>
      <Closing {...props} />
      <Offline {...props} />
      <Approval {...props} />
      <ExportReports {...props} />
      <StoryNotes lang={props.lang}
        kept={zh ? '审批和核实是两件事。把这两个时间点分开，既能保留门店交上来的原件，也能解释最后的营业额。'
          : 'Approval and settlement happen at different times. Keeping both snapshots lets accounting explain a change all the way back to the signed sheet.'}
        next={zh ? '我想测试两台离线设备同时修改一份草稿的情况，看看重新联网后，哪些内容出现冲突是否一目了然。'
          : 'I’d edit the same report on two offline devices and check whether the conflicting changes are easy to spot when they reconnect.'} />
    </>
  )
}
