import { TourButton } from '../tour/TourButton'
import type { CoverProps } from '../tour/types'
import entry from './images/entry.webp'
import './daybook.css'

export function DaybookCover({ lang, onOpen }: CoverProps) {
  const zh = lang === 'zh'
  return (
    <div className="daybook-cover">
      <div className="daybook-pitch">
        <p>
          {zh ? '多出的' : 'Where did the extra'}{' '}
          <strong>{zh ? '280 港元' : 'HK$280'}</strong>{' '}
          {zh ? '从哪儿来？' : 'come from?'}
        </p>
        <TourButton lang={lang} onOpen={onOpen} />
      </div>
      <div className="daybook-desk" aria-hidden="true">
        <div className="daybook-phone">
          <img src={entry} width="1620" height="1215" alt="" />
        </div>
        <div className="daybook-slip">
          <div>
            <strong>Willow Kitchen</strong>
            <small>18 SEP 2026 · VISA</small>
            <p>{zh ? '日报' : 'Report'} <b>4,620</b></p>
            <p>{zh ? '结算' : 'Settled'} <b>4,900</b></p>
            <p>{zh ? '差额' : 'Diff.'} <b>+280</b></p>
            <svg viewBox="0 0 132 54" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="4">
              <path d="M99 7C67-3 3 9 3 29c0 25 103 29 124 3C144 11 76 0 40 11" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}
