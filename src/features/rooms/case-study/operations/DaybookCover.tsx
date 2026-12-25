import type { ReactNode } from 'react'
import entry from './images/entry.webp'
import offline from './images/offline.webp'
import review from './images/review.webp'
import './daybook.css'

export function Paper() {
  return (
    <span className="day-paper">
      <img alt="" src={review} width="1980" height="1269" draggable={false} />
    </span>
  )
}

type Still = 'keypad' | 'receipt' | 'offline' | 'submit'

export function Phone({ still, children }: { readonly still: Still; readonly children?: ReactNode }) {
  return (
    <span className="day-phone" data-still={still}>
      <span className="day-display">
        <span className="day-status">
          <span>9:41</span>
          <svg viewBox="0 0 64 14" fill="currentColor">
            <path d="M0 9h3v4H0zm4.5-2h3v6h-3zM9 4h3v9H9zm4.5-3h3v12h-3z"/>
            {still !== 'offline' && <path d="M20 4q9-8 18 0l-2.2 2.3q-7-5.9-13.6 0zM23.5 7.5q5.5-5 11 0l-2.2 2.2q-3.3-2.5-6.6 0zM27 11q2-2.2 4 0l-2 2.6Z"/>}
            <rect x="41" y="2" width="20" height="10" rx="2.5" stroke="currentColor" fill="none"/>
            <rect x="43" y="4" width="15" height="6" rx="1.1"/>
            <path d="M63 5q2 2 0 4"/>
          </svg>
        </span>
        <span className="day-screen">
          <img alt="" src={still === 'offline' || still === 'submit' ? offline : entry}
               loading={still === 'keypad' ? 'eager' : 'lazy'} width="1620" height="1215" draggable={false} />
          {children}
        </span>
        <span className="day-home" />
      </span>
    </span>
  )
}

export function DaybookCover() {
  return (
    <div className="daybook-cover" aria-hidden="true">
      <div className="day-camera">
        <div className="day-stack">
          <Paper />
          <svg className="day-pen" viewBox="0 0 118 44" fill="none">
            <path d="M92 6C77 0 16 6 6 22S43 43 77 38C123 32 124 10 87 9c-13-1-34 1-38 2"
              stroke="#e14f1a" strokeWidth="2.9" strokeLinecap="round" pathLength="1" />
          </svg>
        </div>
        <Phone still="keypad">
          <span className="day-amount on-row" />
          <span className="day-amount on-pad" />
          <span className="day-tap" />
        </Phone>
      </div>
    </div>
  )
}
