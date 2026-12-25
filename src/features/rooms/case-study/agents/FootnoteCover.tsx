import type { CoverProps } from '../tour/types'
import './footnote.css'

// Condensed from the comparison on page 1. The cover opens the full original in the viewer.
export function FootnoteCover({ lang }: CoverProps) {
  const zh = lang === 'zh'
  return (
    <div className="fn-film" aria-hidden="true">
      <div className="fn-answer">
        <div className="fn-request">{zh ? '第 3.3 条有什么改动？' : 'What changed in clause 3.3?'}</div>
        <div className="fn-read">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
          </svg>
          {zh ? '已搜索 · 读取了两份文件' : 'Searched · Read files ×2'}
        </div>
        <div className="fn-lead">
          {zh ? '检查前的通知期延长了一倍。' : 'The inspection notice period doubled.'}
          <div className="fn-terms">
            <b>{zh ? '7 天' : '7 days'}</b> <span>2</span>
            <svg viewBox="0 0 28 16" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M1 8h24M18 1l7 7-7 7" />
            </svg>
            <b>{zh ? '14 个日历日' : '14 calendar days'}</b> <span className="fn-one">1
              <svg className="fn-pointer" viewBox="0 0 28 32">
                <path d="M2 2l22 14-10 2-5 9Z" fill="#221f18" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round"/>
              </svg>
            </span>
          </div>
        </div>
      </div>
      <div className="fn-inspector" lang="en">
        <div className="fn-filename"><span>1</span> Envelope-Spec-Rev-B.pdf</div>
        <div className="fn-paper">
          <div>3.0 &nbsp; Inspection &amp; Submittal Lead Times</div>
          <p><b>3.3 &nbsp;Pre-Installation Inspection Notice</b><br/>
            …at least <mark>14 calendar days</mark> prior to scheduled site mock-up testing and anchor pull-out verification.
          </p>
          <b>3.5 &nbsp;Rooftop Acoustic Louver Finish</b>
        </div>
      </div>
    </div>
  )
}
