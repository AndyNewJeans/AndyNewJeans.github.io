import { useId } from 'react'
import forecast from './images/forecast.webp'
import './plotline.css'

/* Draw the plot at the coordinates of the source capture so the close-up
   stays sharp while the camera pulls back to the original workspace. */
const recorded = 'M130 477Q149 473 163 469L174 364Q229 347 285 364L296 254L307 359Q362 375 417 359L428 469L439 364Q494 347 561 367L572 472Q628 490 694 469L705 364Q760 347 826 367L837 472Q862 479 881 480'
const predicted = 'M893 469l11-1 11 2 11-5 11-1 11-3 11 3 11-104 11-3 11-4 11 0 11-2 11-2 11 1 11 3 11 0 11 3 11 3 12-1 11 102 11 3 11 2 11 2 11 3'

export function ForecastCover() {
  const maskId = useId()
  return (
    <div className="plot-cover" aria-hidden="true">
      <div className="plot-camera">
        <img src={forecast} alt="" width="1220" height="662" draggable={false} />
        <svg viewBox="0 0 1220 662" fill="none">
          <defs>
            <clipPath id={maskId}><rect x="887" y="200" width="266" height="296" className="plot-unveil"/></clipPath>
          </defs>
          <rect x="125" y="198" width="1028" height="322" fill="white"/>
          {[208,265,322,378,435,492].map(y => <path key={y} d={'M130 '+y+'H1147'} stroke="#eaeceb"/>)}
          <path d={recorded} stroke="#353535" strokeWidth="1.9" strokeLinejoin="round"/>
          <g clipPath={'url(#' + maskId + ')'}>
            <path d="M893 447l22 2 11-5 11-1 11-3 11 3 11-104 21-6 34-4 33 4 22 5 12-1 11 102 44 9v42l-44-9-11-102-12 1-22-6-33-4-34 5-21 6-11 104-11-3-11 3-11 0-11 5-22-1Z" fill="#fae9db"/>
            <path d={predicted} stroke="#269d9e" strokeWidth="2.9" strokeDasharray="5 4" strokeLinejoin="round"/>
          </g>
          <g fontFamily="Arial, sans-serif" textAnchor="middle" fill="#3f4141" fontSize="11.3">
            <text x="229" y="510">Sep 19, 12:00</text><text x="361" y="510">Sep 20</text>
            <text x="494" y="510">12:00</text><text x="627" y="510">Sep 21</text>
            <text x="760" y="510">12:00</text><text x="893" y="510">Sep 22</text><text x="1025" y="510">12:00</text>
          </g>
          <g className="plot-sample">
            <path d="M1025 209V493" stroke="#898f91" strokeDasharray="3 3"/>
            <circle cx="1025" cy="349" r="5.8" fill="#219b9f" stroke="#fff" strokeWidth="2"/>
            <g transform="translate(854 259)" fontSize="13" fontFamily="Arial,sans-serif" fill="#181c1f">
              <rect className="plot-tip" width="153" height="65" rx="7" fill="white" stroke="#eceef0"/>
              <text x="14" y="24" fontWeight="600">Sep 22, 12:00</text>
              <circle cx="19" cy="45" r="4.5" fill="#269d9e"/>
              <text x="31" y="49">ETS</text><text x="139" y="49" textAnchor="end" fontWeight="600">17.5 kW</text>
            </g>
            <path d="M1030 355l4.2 21 4-6.3 5.4 8.9 3.7-2.1-5.2-8.9 7.2-.7Z" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" fill="#16181b"/>
          </g>
        </svg>
      </div>
    </div>
  )
}
