import type { ReactNode } from 'react'

interface HeadingProps {
  readonly active: boolean
  readonly className: string
  readonly lang?: string
  readonly children: ReactNode
}

export function RoomHeading({ active, className, lang, children }: HeadingProps) {
  return (
    <h1
      id={active ? 'room-heading' : undefined}
      tabIndex={active ? -1 : undefined}
      className={className}
      lang={lang}
    >
      {children}
    </h1>
  )
}
