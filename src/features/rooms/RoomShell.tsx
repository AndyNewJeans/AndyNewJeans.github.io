import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { GlassCopyActionProps } from '@/adapters/liquid-glass/types'
import { getRoom, type CopyTargetKind, type Lang, type RoomId } from '@/domain'
import { AboutRoom } from './about/AboutRoom'
import { CaseStudyRoom } from './case-study/CaseStudyRoom'
import { StackRoom } from './stack/StackRoom'

export interface RoomShellProps {
  readonly room: RoomId
  readonly active: boolean
  readonly settled: boolean
  readonly lang: Lang
  readonly headingRef?: (el: HTMLHeadingElement | null) => void
  readonly onSelectRoom: (room: RoomId) => void
  readonly renderCopyAction?: (props: GlassCopyActionProps) => ReactNode
  readonly onCopySuccess?: (value: string, kind?: CopyTargetKind) => void
  readonly onCopyError?: (error: unknown, kind?: CopyTargetKind) => void
}

export function RoomShell({
  room,
  active,
  settled,
  lang,
  headingRef,
  onSelectRoom,
  renderCopyAction,
  onCopySuccess,
  onCopyError,
}: RoomShellProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const roomDef = getRoom(room)

  useLayoutEffect(() => {
    if (active && scrollRef.current) {
      scrollRef.current.scrollTop = 0
    }
  }, [active])

  const contentKindClass = roomDef.kind === 'project' ? 'case' : roomDef.kind
  const headingProps = headingRef ? { headingRef } : {}

  return (
    <div ref={scrollRef} className="room-scroll">
      <div className={`room-content kind-${contentKindClass}`}>
        {roomDef.kind === 'about' && (
          <AboutRoom
            content={roomDef.content}
            active={active}
            lang={lang}
            {...headingProps}
            {...(renderCopyAction ? { renderCopyAction } : {})}
            {...(onCopySuccess ? { onCopySuccess } : {})}
            {...(onCopyError ? { onCopyError } : {})}
          />
        )}

        {roomDef.kind === 'stack' && (
          <StackRoom
            content={roomDef.content}
            active={active}
            lang={lang}
            {...headingProps}
          />
        )}

        {roomDef.kind === 'project' && (
          <CaseStudyRoom
            project={roomDef}
            active={active}
            settled={settled}
            lang={lang}
            scrollerRef={scrollRef}
            {...headingProps}
            onSelectRoom={onSelectRoom}
          />
        )}
      </div>
    </div>
  )
}
