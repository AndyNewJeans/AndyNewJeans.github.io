import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ABOUT_CONTENT,
  ROOM_IDS,
  PROJECT_ROOM_IDS,
  t,
  ROOM_REGISTRY,
} from '@/domain'
import { ChromeControls } from '@/features/chrome'
import { RoomShell } from '@/features/rooms'
import { tours } from '@/features/rooms/case-study/tours'
import { CaseStudyRoom } from '@/features/rooms/case-study/CaseStudyRoom'
import { StackRoom } from '@/features/rooms/stack/StackRoom'
import { RoomIcon } from '@/features/icons'
import { copyText } from '@/platform'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('StackRoom', () => {
  it('shows only the five categories in the gallery and opens tools on tap', () => {
    const { container } = render(
      <StackRoom active lang="en" content={ROOM_REGISTRY.stack.content} />,
    )
    expect(container.querySelectorAll('.stack-gallery button')).toHaveLength(5)
    expect(container.querySelector('.stack-gallery a')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Frontend' }))
    const details = screen.getByRole('dialog', { name: 'Frontend' })
    expect(details.textContent).toContain('TypeScript')
    expect(details.querySelectorAll('button')).toHaveLength(1)
    expect(details.querySelector('a')).toBeNull()
  })
})

describe('Chrome controls', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/#agents')
  })

  it('moves focus to the room heading without changing the route', () => {
    const heading = render(<h1 id="room-heading" tabIndex={-1}>Project</h1>)
    const onGoHome = vi.fn()
    const onToggleTheme = vi.fn()
    const onChangeLang = vi.fn()

    render(
      <ChromeControls
        lang="en"
        resolvedTheme="light"
        onGoHome={onGoHome}
        onToggleTheme={onToggleTheme}
        onChangeLang={onChangeLang}
      />,
    )

    const skipLink = screen.getByRole('link', { name: /skip to portfolio sections/i })
    expect(skipLink.getAttribute('href')).toBe('#skip-main')
    expect(window.location.hash).toBe('#agents')

    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true })
    skipLink.dispatchEvent(clickEvent)

    expect(clickEvent.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(heading.getByRole('heading'))
    expect(window.location.hash).toBe('#agents')

    fireEvent.click(screen.getByRole('button', { name: /return to home stage/i }))
    expect(onGoHome).toHaveBeenCalledTimes(1)
  })

  it('lets the visitor change language and theme with the actual controls', () => {
    const onToggleTheme = vi.fn()
    const onChangeLang = vi.fn()
    render(
      <ChromeControls
        lang="zh"
        resolvedTheme="dark"
        onGoHome={vi.fn()}
        onToggleTheme={onToggleTheme}
        onChangeLang={onChangeLang}
      />,
    )
    fireEvent.click(screen.getByText('EN'))
    expect(onChangeLang).toHaveBeenCalledWith('en')
    fireEvent.click(screen.getByRole('switch'))
    expect(onToggleTheme).toHaveBeenCalledTimes(1)
  })
})

describe('copyText fallback & error propagation', () => {
  it('falls back cleanly to document.execCommand("copy") when navigator.clipboard.writeText rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'))
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })

    const execCommand = vi.fn().mockReturnValue(true)
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    })

    await expect(copyText('https://github.com/AndyNewJeans')).resolves.toBeUndefined()
    expect(writeText).toHaveBeenCalledWith('https://github.com/AndyNewJeans')
    expect(execCommand).toHaveBeenCalledWith('copy')
  })

  it('surfaces an error instead of silently failing when both Clipboard API and execCommand fail', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Denied'))
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })

    const execCommand = vi.fn().mockReturnValue(false)
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    })

    await expect(copyText('https://github.com/AndyNewJeans')).rejects.toThrow(
      /unable to copy/i,
    )
  })
})

describe('Case study metadata, galleries and navigation', () => {
  it.each(PROJECT_ROOM_IDS)('gives %s a bilingual story, an indexed gallery and a rail in reading order', id => {
    const project = ROOM_REGISTRY[id]
    const tour = tours[id]
    expect(tour.screens[0].id).toBe('overview')
    expect(new Set(tour.chapters.map(chapter => chapter.id)).size).toBe(tour.chapters.length)
    expect(new Set(tour.screens.map(shot => shot.id)).size).toBe(tour.screens.length)
    for (const lang of ['en', 'zh'] as const) {
      const { container, unmount } = render(
        <RoomShell room={project} active settled lang={lang} onSelectRoom={vi.fn()} />,
      )
      const sections = Array.from(container.querySelectorAll('[data-sec]'), el => el.getAttribute('data-sec'))
      expect(sections).toEqual(['overview', ...tour.chapters.map(section => section.id)])
      const labels = tour.chapters.map(section => t(section.label, lang).trim())
      expect(labels).not.toContain('')
      expect(Array.from(container.querySelectorAll('.rail-jump'), el => el.textContent)).toEqual(labels)
      for (const field of Object.values(tour.intro)) {
        const value = t(field, lang).trim()
        expect(value).not.toBe('')
        expect(screen.getByText(value)).toBeTruthy()
      }
      for (const shot of tour.screens) {
        expect(t(shot.alt, lang).trim()).not.toBe('')
        expect(t(shot.title, lang).trim()).not.toBe('')
        expect(t(shot.description, lang).trim()).not.toBe('')
        expect(shot.detail[0]).toBeGreaterThanOrEqual(0)
        expect(shot.detail[1]).toBeGreaterThanOrEqual(0)
        expect(shot.detail[0]).toBeLessThan(shot.width)
        expect(shot.detail[1]).toBeLessThan(shot.height)
      }
      unmount()
    }
  })

  it.each(PROJECT_ROOM_IDS)('opens the screens linked by %s and returns focus to each trigger', id => {
    const { container } = render(
      <RoomShell room={ROOM_REGISTRY[id]} active settled lang="en" onSelectRoom={vi.fn()} />,
    )
    const opened = new Set<string>()
    for (const trigger of container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')) {
      fireEvent.click(trigger)
      const viewer = screen.getByRole('dialog')
      const title = viewer.querySelector('h2')!.textContent
      opened.add(title)
      fireEvent.click(screen.getByRole('button', { name: 'Close tour' }))
      expect(document.activeElement).toBe(trigger)
      expect(screen.queryByRole('dialog')).toBeNull()
    }
    expect(opened).toEqual(new Set(tours[id].screens.map(shot => shot.title.en)))
  })

  it('shows the product metadata and links to the next project', () => {
    const onSelectRoom = vi.fn()
    const project = ROOM_REGISTRY.agents

    function CaseHarness() {
      const scrollerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div ref={scrollerRef} className="room-scroll">
          <CaseStudyRoom
            project={project}
            active
            settled
            lang="en"
            scrollerRef={scrollerRef}
            onSelectRoom={onSelectRoom}
          />
        </div>
      )
    }

    const { container } = render(<CaseHarness />)

    const fields = container.querySelectorAll('.case-meta dt')
    expect(Array.from(fields, (field) => field.textContent)).toEqual(['Role', 'Platform', 'Stack'])

    // Zero eyebrow element
    expect(container.querySelector('.eyebrow')).toBeNull()

    expect(container.querySelector('.tour-icon')).toBeTruthy()
    expect(container.querySelector('h1')?.textContent).toBe(project.label.en)
    expect(container.querySelector('.story-film')).toBeTruthy()

    // CaseNextPlate click navigates to next room (agents -> operations)
    const nextButton = container.querySelector<HTMLButtonElement>('button.case-next')
    expect(nextButton).not.toBeNull()
    fireEvent.click(nextButton!)
    expect(onSelectRoom).toHaveBeenCalledWith('operations')
  })
})

describe('RoomShell archetype dispatch & charm previews', () => {
  it('renders the About contact buttons and the artwork for each room', () => {
    const { container } = render(
      <RoomShell
        room={ROOM_REGISTRY.about}
        active
        settled
        lang="en"
        onSelectRoom={vi.fn()}
      />,
    )

    expect(container.querySelector('.room-content.kind-about')).not.toBeNull()
    const copyButtons = screen.getAllByRole('button', { name: 'Copy' })
    expect(copyButtons).toHaveLength(2)
    expect(
      container.querySelector('a[href="mailto:andy.chianghotin@gmail.com"]'),
    ).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      ABOUT_CONTENT.headline.en,
    )

    for (const id of ROOM_IDS) {
      const { container: specContainer, unmount } = render(<RoomIcon id={id} />)
      const preview = specContainer.querySelector('img')
      expect(preview?.getAttribute('src')).toBe(`/charms/${id}.webp`)
      expect(preview?.getAttribute('alt')).toBe('')
      unmount()
    }
  })
})
