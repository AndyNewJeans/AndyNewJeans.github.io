import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ABOUT_CONTENT, CASE_SECTIONS, ROOM_IDS, getProjectRoom } from '@/domain'
import { ChromeControls } from '@/features/chrome'
import {
  CaseStudyRoom,
  RoomShell,
  StackRoom,
  copyText,
  useCaseStudyRail,
  useClipboardCopy,
} from '@/features/rooms'
import { Specimen } from '@/features/specimens'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('StackRoom keycap filter & structure', () => {
  it('clicking AI keycap highlights BOTH ai and delivery (Testing & CI) cards and dims the other 3', () => {
    const onSelectRoom = vi.fn()
    const { container } = render(
      <StackRoom active lang="en" onSelectRoom={onSelectRoom} />,
    )

    // Zero eyebrow in Stack room
    expect(container.querySelector('.eyebrow')).toBeNull()

    // 4 shared brass CornerHardware studs
    expect(container.querySelectorAll('.hw-dot.hw-brass')).toHaveLength(4)

    const aiButton = screen.getByRole('button', { name: 'AI' })
    expect(aiButton.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(aiButton)
    expect(aiButton.getAttribute('aria-pressed')).toBe('true')

    const cards = Array.from(container.querySelectorAll<HTMLElement>('.stack-card'))
    expect(cards).toHaveLength(5)

    const highlighted = cards
      .filter((el) => el.classList.contains('is-highlighted'))
      .map((el) => el.dataset.category)
    const dimmed = cards
      .filter((el) => el.classList.contains('is-dimmed'))
      .map((el) => el.dataset.category)

    expect(highlighted).toEqual(['ai', 'delivery'])
    expect(dimmed).toEqual(['frontend', 'backend', 'data'])

    // Clicking AI again clears the filter cleanly
    fireEvent.click(aiButton)
    expect(aiButton.getAttribute('aria-pressed')).toBe('false')
    expect(container.querySelectorAll('.stack-card.is-highlighted')).toHaveLength(0)
    expect(container.querySelectorAll('.stack-card.is-dimmed')).toHaveLength(0)

    // Clicking a related project jump calls onSelectRoom
    fireEvent.click(screen.getAllByRole('button', { name: /AI & RAG/ })[0])
    expect(onSelectRoom).toHaveBeenCalledWith('ai-rag')
  })
})

describe('ChromeControls skip-link & injected control slots', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/#ai-rag')
  })

  it('invokes onSkipToContent without mutating window.location.hash', () => {
    const onSkipToContent = vi.fn()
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
        onSkipToContent={onSkipToContent}
      />,
    )

    const skipLink = screen.getByRole('link', { name: /skip to portfolio sections/i })
    expect(skipLink.getAttribute('href')).toBe('#skip-main')
    expect(window.location.hash).toBe('#ai-rag')

    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true })
    skipLink.dispatchEvent(clickEvent)

    expect(clickEvent.defaultPrevented).toBe(true)
    expect(onSkipToContent).toHaveBeenCalledTimes(1)
    expect(window.location.hash).toBe('#ai-rag')

    fireEvent.click(screen.getByRole('button', { name: /return to home stage/i }))
    expect(onGoHome).toHaveBeenCalledTimes(1)
  })

  it('renders cleanly through injected vendor adapter slots with zero vendor imports', () => {
    const renderLangControl = vi.fn((props) => (
      <div data-testid="injected-lang" data-value={props.value} />
    ))
    const renderThemeSwitch = vi.fn((props) => (
      <button
        type="button"
        role="switch"
        data-testid="injected-switch"
        aria-checked={props.checked}
        onClick={() => props.onChange(!props.checked)}
      >
        {props.label}
      </button>
    ))
    const onToggleTheme = vi.fn()

    render(
      <ChromeControls
        lang="zh"
        resolvedTheme="dark"
        onGoHome={vi.fn()}
        onToggleTheme={onToggleTheme}
        onChangeLang={vi.fn()}
        onSkipToContent={vi.fn()}
        renderLangControl={renderLangControl}
        renderThemeSwitch={renderThemeSwitch}
      />,
    )

    expect(screen.getByTestId('injected-lang').dataset.value).toBe('zh')
    fireEvent.click(screen.getByTestId('injected-switch'))
    expect(onToggleTheme).toHaveBeenCalledTimes(1)
  })
})

describe('useClipboardCopy fallback & error propagation', () => {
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

    function Probe() {
      const { copyText: doCopy, lastError } = useClipboardCopy()
      return (
        <div>
          <button
            type="button"
            onClick={() => {
              void doCopy('https://github.com/AndyNewJeans').catch(() => {})
            }}
          >
            Copy
          </button>
          <span data-testid="err">{lastError?.message ?? ''}</span>
        </div>
      )
    }

    render(<Probe />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
      await Promise.resolve()
    })

    expect(screen.getByTestId('err').textContent).toMatch(/unable to copy/i)
  })
})

describe('CaseStudyRoom structure, a11y list roles, and CaseNextPlate', () => {
  it('has zero eyebrow, role="list" on .case-ol lists, zero dead --badge-accent, and triggers onSelectRoom on CaseNextPlate click', () => {
    const onSelectRoom = vi.fn()
    const project = getProjectRoom('ai-rag')!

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

    // Zero eyebrow element
    expect(container.querySelector('.eyebrow')).toBeNull()

    // Explicit role="list" on both .case-ol ordered lists (Safari list-style:none semantics)
    const lists = Array.from(container.querySelectorAll('ol.case-ol'))
    expect(lists).toHaveLength(2)
    for (const list of lists) {
      expect(list.getAttribute('role')).toBe('list')
    }

    // Zero dead --badge-accent inline style
    const iconBadge = container.querySelector<HTMLElement>('.case-icon-badge')
    const nextBadge = container.querySelector<HTMLElement>('.next-icon-badge')
    expect(iconBadge?.style.getPropertyValue('--badge-accent')).toBe('')
    expect(nextBadge?.style.getPropertyValue('--badge-accent')).toBe('')

    // CaseNextPlate click navigates to next room (ai-rag -> order-flow)
    const nextButton = container.querySelector<HTMLButtonElement>('button.case-next')
    expect(nextButton).not.toBeNull()
    fireEvent.click(nextButton!)
    expect(onSelectRoom).toHaveBeenCalledWith('order-flow')
  })

  it('clears click-pin on wheel, touchstart, pointerdown, and scroll-key keydown', () => {
    let latestIsPinned: () => boolean = () => false

    function RailPinProbe() {
      const scrollerRef = useRef<HTMLDivElement | null>(null)
      const rail = useCaseStudyRail({
        scrollerRef,
        sections: CASE_SECTIONS,
        active: true,
        lang: 'en',
        roomId: 'ai-rag',
      })
      latestIsPinned = rail.isPinned
      return (
        <div ref={scrollerRef} data-testid="scroller">
          <nav ref={rail.railRef}>
            {CASE_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                ref={rail.setButtonRef(sec.id)}
                type="button"
                onClick={() => rail.jumpToSection(sec.id)}
              >
                {sec.label.en}
              </button>
            ))}
          </nav>
          <div data-sec="overview" />
          <div data-sec="problem" />
          <div data-sec="details" />
        </div>
      )
    }

    render(<RailPinProbe />)
    const scroller = screen.getByTestId('scroller')
    scroller.scrollTo = vi.fn()

    const problemBtn = screen.getByRole('button', { name: 'Problem' })

    fireEvent.click(problemBtn)
    expect(latestIsPinned()).toBe(true)
    fireEvent.wheel(scroller)
    expect(latestIsPinned()).toBe(false)

    fireEvent.click(problemBtn)
    expect(latestIsPinned()).toBe(true)
    fireEvent.touchStart(scroller)
    expect(latestIsPinned()).toBe(false)

    fireEvent.click(problemBtn)
    expect(latestIsPinned()).toBe(true)
    fireEvent.pointerDown(scroller)
    expect(latestIsPinned()).toBe(false)

    for (const key of ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End']) {
      fireEvent.click(problemBtn)
      expect(latestIsPinned()).toBe(true)
      fireEvent.keyDown(window, { key })
      expect(latestIsPinned()).toBe(false)
    }
  })
})

describe('RoomShell archetype dispatch & Specimens theme tokenization', () => {
  it('dispatches About room with injected renderCopyAction and renders theme-tokenized Specimens without hardcoded hex attributes', () => {
    const renderCopyAction = vi.fn((props) => (
      <button type="button" data-testid="custom-copy" onClick={() => void props.onCopy()}>
        {props.idleLabel}
      </button>
    ))

    const { container } = render(
      <RoomShell
        room="about"
        active
        settled
        lang="en"
        onSelectRoom={vi.fn()}
        renderCopyAction={renderCopyAction}
      />,
    )

    expect(container.querySelector('.room-content.kind-about')).not.toBeNull()
    const copyButtons = screen.getAllByTestId('custom-copy')
    expect(copyButtons).toHaveLength(2)
    expect(copyButtons.map((btn) => btn.textContent)).toEqual(['Copy', 'Copy'])
    expect(
      container.querySelector('a[href="mailto:andy.chianghotin@gmail.com"]'),
    ).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      ABOUT_CONTENT.headline.en,
    )

    for (const id of ROOM_IDS) {
      const { container: specContainer, unmount } = render(<Specimen id={id} />)
      const html = specContainer.innerHTML
      expect(specContainer.querySelector('svg')).not.toBeNull()
      expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b/)
      unmount()
    }
  })
})
