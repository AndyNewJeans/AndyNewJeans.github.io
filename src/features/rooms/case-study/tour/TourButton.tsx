import type { CoverProps } from './types'

export function TourButton({ lang, onOpen }: Pick<CoverProps, 'lang' | 'onOpen'>) {
  return (
    <button className="tour-open" type="button" aria-haspopup="dialog" onClick={onOpen}>
      {lang === 'zh' ? '浏览产品' : 'Product tour'}
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 16 16 4M5 4h11v11" />
      </svg>
    </button>
  )
}
