import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GlassCopyAction } from '@/adapters/liquid-glass'
import {
  CONTACT_EMAIL,
  CONTACT_EMAIL_URL,
  COPY_TARGETS,
  COPY_TARGET_KINDS,
  COPY_TARGET_LIST,
  GITHUB_DISPLAY_URL,
  GITHUB_HANDLE,
  GITHUB_URL,
  ROOM_REGISTRY,
} from '@/domain'
import { AboutRoom } from '@/features/rooms/about/AboutRoom'
import { GithubCardTray } from '@/features/rooms/about/GithubCardTray'
import { StackRoom } from '@/features/rooms/stack/StackRoom'
import { copyText } from '@/platform'

interface MatchMediaController {
  setMatches: (next: boolean) => void
}

function stubMatchMedia(initialMatches: boolean): MatchMediaController {
  let matches = initialMatches
  const listeners = new Set<(event: MediaQueryListEvent) => void>()

  const mediaQueryList = {
    media: '(min-width: 701px)',
    get matches() {
      return matches
    },
    onchange: null,
    addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'change' && typeof listener === 'function') {
        listeners.add(listener as (event: MediaQueryListEvent) => void)
      }
    }),
    removeEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'change' && typeof listener === 'function') {
        listeners.delete(listener as (event: MediaQueryListEvent) => void)
      }
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => true),
  } as unknown as MediaQueryList

  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => mediaQueryList),
  )

  return {
    setMatches(next: boolean) {
      matches = next
      const event = { matches: next, media: '(min-width: 701px)' } as MediaQueryListEvent
      for (const listener of listeners) {
        listener(event)
      }
    },
  }
}

function triggerKeyboardFocusVisible(element: HTMLElement): void {
  const originalMatches = element.matches.bind(element)
  vi.spyOn(element, 'matches').mockImplementation((selector: string) =>
    selector === ':focus-visible' ? true : originalMatches(selector),
  )
  element.focus()
  fireEvent.focus(element)
}

function dispatchPointerEvent(
  element: Element,
  type: 'pointerenter' | 'pointerleave',
  pointerType: 'mouse' | 'touch' = 'mouse',
): void {
  if (type === 'pointerenter') {
    fireEvent.pointerEnter(element, { pointerType })
  } else {
    fireEvent.pointerLeave(element, { pointerType })
  }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('D1 · Typed copy target definitions', () => {
  it('defines ordered GitHub and Email targets with values, hrefs, and bilingual labels', () => {
    expect(COPY_TARGET_KINDS).toEqual(['github', 'email'])
    expect(COPY_TARGET_LIST.map((target) => target.kind)).toEqual(['github', 'email'])

    expect(COPY_TARGETS.github).toMatchObject({
      kind: 'github',
      value: GITHUB_URL,
      displayValue: GITHUB_DISPLAY_URL,
      href: GITHUB_URL,
      external: true,
      subLabel: { en: GITHUB_HANDLE, zh: GITHUB_HANDLE },
    })

    expect(COPY_TARGETS.email).toMatchObject({
      kind: 'email',
      value: CONTACT_EMAIL,
      displayValue: CONTACT_EMAIL,
      href: CONTACT_EMAIL_URL,
      external: false,
    })

    for (const target of COPY_TARGET_LIST) {
      expect(target.ctaLabel.en.length).toBeGreaterThan(0)
      expect(target.ctaLabel.zh.length).toBeGreaterThan(0)
      expect(target.subLabel.en.length).toBeGreaterThan(0)
      expect(target.subLabel.zh.length).toBeGreaterThan(0)
      expect(target.successToastTitle.en.length).toBeGreaterThan(0)
      expect(target.successToastTitle.zh.length).toBeGreaterThan(0)
      expect(target.errorToastTitle.en.length).toBeGreaterThan(0)
      expect(target.errorToastTitle.zh.length).toBeGreaterThan(0)
    }
  })
})

describe('D1 · Pure clipboard transport (copyText)', () => {
  it('invokes navigator.clipboard.writeText synchronously during the gesture', async () => {
    const order: string[] = []
    const writeText = vi.fn(() => {
      order.push('writeText-called')
      return Promise.resolve()
    })
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })

    const promise = copyText(GITHUB_URL)
    order.push('after-call')
    await promise

    expect(order).toEqual(['writeText-called', 'after-call'])
    expect(writeText).toHaveBeenCalledWith(GITHUB_URL)
  })

  it('falls back to execCommand("copy"), removes textarea, and restores previous focus on rejection', async () => {
    const trigger = document.createElement('button')
    document.body.append(trigger)
    trigger.focus()
    expect(document.activeElement).toBe(trigger)

    const writeText = vi.fn().mockRejectedValue(new Error('NotAllowedError'))
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })

    let copiedValue = ''
    const execCommand = vi.fn(() => {
      const ta = document.body.querySelector('textarea')
      copiedValue = ta?.value ?? ''
      return true
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    })

    await expect(copyText(CONTACT_EMAIL)).resolves.toBeUndefined()
    expect(writeText).toHaveBeenCalledWith(CONTACT_EMAIL)
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(copiedValue).toBe(CONTACT_EMAIL)
    expect(document.body.querySelector('textarea')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    trigger.remove()
  })

  it('throws a normalized error and still cleans up textarea + restores focus when both paths fail', async () => {
    const trigger = document.createElement('button')
    document.body.append(trigger)
    trigger.focus()

    const writeText = vi.fn().mockRejectedValue('string rejection')
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })

    const execCommand = vi.fn(() => {
      throw new Error('execCommand blocked')
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    })

    await expect(copyText(GITHUB_URL)).rejects.toThrow('Unable to copy text to clipboard')
    expect(document.body.querySelector('textarea')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    trigger.remove()
  })
})

describe.each([
  {
    name: 'GlassCopyAction',
    renderTray: (props: {
      onCopySuccess: (value: string, kind?: 'github' | 'email') => void
      onCopyError: (error: unknown, kind?: 'github' | 'email') => void
    }) =>
      render(
        <GithubCardTray
          lang="en"
          renderCopyAction={(copyProps) => <GlassCopyAction {...copyProps} />}
          onCopySuccess={props.onCopySuccess}
          onCopyError={props.onCopyError}
        />,
      ),
  },
  {
    name: 'DefaultCopyAction',
    renderTray: (props: {
      onCopySuccess: (value: string, kind?: 'github' | 'email') => void
      onCopyError: (error: unknown, kind?: 'github' | 'email') => void
    }) =>
      render(
        <GithubCardTray
          lang="en"
          onCopySuccess={props.onCopySuccess}
          onCopyError={props.onCopyError}
        />,
      ),
  },
])('D1 · Unified copy lifecycle ($name)', ({ renderTray }) => {
  it('enforces double-press lockout during pending and success, emits single announcement & toast, and resets after 2200ms', async () => {
    vi.useFakeTimers()

    let resolveWrite!: () => void
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveWrite = resolve
        }),
    )
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })

    const onCopySuccess = vi.fn()
    const onCopyError = vi.fn()
    const { container } = renderTray({ onCopySuccess, onCopyError })

    const githubBar = container.querySelector<HTMLElement>('[data-copy-target="github"]')!
    const button = within(githubBar).getByRole('button')
    const statusOutput = within(githubBar).getByRole('status')

    expect(button.getAttribute('data-state')).toBe('idle')
    expect(statusOutput.textContent).toBe('')

    // Click 1 starts copy synchronously; rapid same-tick Click 2 is locked out before re-render
    fireEvent.click(button)
    fireEvent.click(button)
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith(GITHUB_URL)
    expect(button.getAttribute('data-state')).toBe('pending')
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(statusOutput.textContent).toBe('Copying')

    // Click while pending after re-render is also locked out
    fireEvent.click(button)
    expect(writeText).toHaveBeenCalledTimes(1)

    // Settle to success
    await act(async () => {
      resolveWrite()
      await Promise.resolve()
    })

    expect(button.getAttribute('data-state')).toBe('success')
    expect(button.getAttribute('aria-busy')).toBe('false')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(statusOutput.textContent).toBe('Copied')
    expect(onCopySuccess).toHaveBeenCalledTimes(1)
    expect(onCopySuccess).toHaveBeenCalledWith(GITHUB_URL, 'github')
    expect(onCopyError).not.toHaveBeenCalled()

    // Click 3 while in success state is also locked out
    fireEvent.click(button)
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(onCopySuccess).toHaveBeenCalledTimes(1)

    // Still locked at 2199ms, unlocks at 2200ms
    act(() => {
      vi.advanceTimersByTime(2199)
    })
    expect(button.getAttribute('data-state')).toBe('success')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(button.getAttribute('data-state')).toBe('idle')
    expect(button.getAttribute('aria-disabled')).toBeNull()
    expect(statusOutput.textContent).toBe('')
  })

  it('normalizes errors, allows immediate retry from error, and resets cleanly', async () => {
    vi.useFakeTimers()

    let attempt = 0
    const writeText = vi.fn(() => {
      attempt += 1
      if (attempt === 1) {
        return Promise.reject(new Error('Clipboard blocked'))
      }
      return Promise.resolve()
    })
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    })

    const onCopySuccess = vi.fn()
    const onCopyError = vi.fn()
    const { container } = renderTray({ onCopySuccess, onCopyError })

    const emailBar = container.querySelector<HTMLElement>('[data-copy-target="email"]')!
    const button = within(emailBar).getByRole('button')
    const statusOutput = within(emailBar).getByRole('status')

    // Attempt 1 fails
    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(button.getAttribute('data-state')).toBe('error')
    expect(button.getAttribute('aria-disabled')).toBeNull()
    expect(statusOutput.textContent).toBe('Copy failed')
    expect(onCopyError).toHaveBeenCalledTimes(1)
    expect(onCopyError.mock.calls[0]?.[0]).toBeInstanceOf(Error)
    expect(onCopyError.mock.calls[0]?.[1]).toBe('email')

    // Advance 1000ms into error auto-reset window, then retry immediately
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(button.getAttribute('data-state')).toBe('error')

    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(writeText).toHaveBeenCalledTimes(2)
    expect(writeText).toHaveBeenLastCalledWith(CONTACT_EMAIL)
    expect(button.getAttribute('data-state')).toBe('success')
    expect(statusOutput.textContent).toBe('Copied')
    expect(onCopySuccess).toHaveBeenCalledTimes(1)
    expect(onCopySuccess).toHaveBeenCalledWith(CONTACT_EMAIL, 'email')

    // Old error timer (at +1200ms) must NOT clobber the new success state
    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(button.getAttribute('data-state')).toBe('success')

    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(button.getAttribute('data-state')).toBe('idle')
  })

  it('auto-resets error state to idle after resetAfter without retry and normalizes non-Error throws', async () => {
    vi.useFakeTimers()

    const writeText = vi.fn(() => Promise.reject('raw string failure'))
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    })

    const onCopySuccess = vi.fn()
    const onCopyError = vi.fn()
    const { container } = renderTray({ onCopySuccess, onCopyError })

    const githubBar = container.querySelector<HTMLElement>('[data-copy-target="github"]')!
    const button = within(githubBar).getByRole('button')
    const statusOutput = within(githubBar).getByRole('status')

    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(button.getAttribute('data-state')).toBe('error')
    expect(statusOutput.textContent).toBe('Copy failed')
    expect(onCopyError).toHaveBeenCalledTimes(1)
    const receivedError = onCopyError.mock.calls[0]?.[0]
    expect(receivedError).toBeInstanceOf(Error)
    expect((receivedError as Error).message).toBe('Unable to copy text to clipboard')

    act(() => {
      vi.advanceTimersByTime(2199)
    })
    expect(button.getAttribute('data-state')).toBe('error')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(button.getAttribute('data-state')).toBe('idle')
    expect(statusOutput.textContent).toBe('')
  })

  it('invokes ZERO onCopySuccess or onCopyError callbacks when settled after unmount', async () => {
    let resolveWrite!: () => void
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveWrite = resolve
        }),
    )
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText },
    })

    const onCopySuccess = vi.fn()
    const onCopyError = vi.fn()
    const first = renderTray({ onCopySuccess, onCopyError })

    const githubBar = first.container.querySelector<HTMLElement>(
      '[data-copy-target="github"]',
    )!
    fireEvent.click(within(githubBar).getByRole('button'))
    first.unmount()

    await act(async () => {
      resolveWrite()
      await Promise.resolve()
    })

    expect(onCopySuccess).not.toHaveBeenCalled()
    expect(onCopyError).not.toHaveBeenCalled()

    // Also verify rejected settlement after unmount fires zero error callbacks
    let rejectWrite!: (err: unknown) => void
    const failingWrite = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectWrite = reject
        }),
    )
    vi.stubGlobal('navigator', {
      ...window.navigator,
      clipboard: { writeText: failingWrite },
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    })

    const second = renderTray({ onCopySuccess, onCopyError })
    const emailBar = second.container.querySelector<HTMLElement>(
      '[data-copy-target="email"]',
    )!
    fireEvent.click(within(emailBar).getByRole('button'))
    second.unmount()

    await act(async () => {
      rejectWrite('aborted')
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(onCopySuccess).not.toHaveBeenCalled()
    expect(onCopyError).not.toHaveBeenCalled()
  })
})

describe('D1 · Direct useCopyAction non-Error normalization', () => {
  it('normalizes non-Error synchronous throws and rejections once into Error instances', async () => {
    const onCopyError = vi.fn()
    render(
      <GlassCopyAction
        idleLabel="Copy"
        pendingLabel="Copying"
        successLabel="Copied"
        errorLabel="Copy failed"
        onCopy={() => Promise.reject('raw string rejection')}
        onCopyError={onCopyError}
      />,
    )

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
      await Promise.resolve()
    })

    expect(onCopyError).toHaveBeenCalledTimes(1)
    const err = onCopyError.mock.calls[0]?.[0]
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).toBe('raw string rejection')
  })
})

describe('D1 · AboutRoom content prop contract', () => {
  it('renders supplied AboutContent prop directly without hardcoded global lookup', () => {
    const { container } = render(
      <AboutRoom active lang="en" content={ROOM_REGISTRY.about.content} />,
    )

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      ROOM_REGISTRY.about.content.headline.en,
    )
    expect(container.querySelectorAll('[data-copy-target]')).toHaveLength(2)
    expect(container.querySelector('a[href="https://github.com/AndyNewJeans"]')?.getAttribute('target')).toBe('_blank')
    expect(container.querySelector('a[href="mailto:andy.chianghotin@gmail.com"]')?.getAttribute('target')).toBeNull()
  })
})

describe('D2 · StackRoom explicit toolkit interaction model', () => {
  it('cancels pending hover when Tab/keyboard focus arrives so keyboard preview wins', () => {
    vi.useFakeTimers()
    stubMatchMedia(true)

    render(<StackRoom active lang="en" content={ROOM_REGISTRY.stack.content} />)
    const frontend = screen.getByRole('button', { name: 'Frontend' })
    const backend = screen.getByRole('button', { name: 'Backend' })

    // Mouse enters Frontend -> 90ms hover timer pending
    dispatchPointerEvent(frontend, 'pointerenter', 'mouse')
    act(() => {
      vi.advanceTimersByTime(50)
    })
    expect(frontend.classList.contains('is-preview')).toBe(false)

    // Keyboard focus arrives on Backend before 90ms hover completes
    act(() => {
      triggerKeyboardFocusVisible(backend)
    })
    expect(backend.classList.contains('is-preview')).toBe(true)
    expect(frontend.classList.contains('is-preview')).toBe(false)

    // Even well past 90ms, cancelled hover must NOT overwrite keyboard focus
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(backend.classList.contains('is-preview')).toBe(true)
    expect(frontend.classList.contains('is-preview')).toBe(false)
  })

  it('keeps keyboard-owned preview open on mouse pointerleave until blur without leaving ghost hover', () => {
    vi.useFakeTimers()
    stubMatchMedia(true)

    render(<StackRoom active lang="en" content={ROOM_REGISTRY.stack.content} />)
    const frontend = screen.getByRole('button', { name: 'Frontend' })
    const backend = screen.getByRole('button', { name: 'Backend' })

    act(() => {
      triggerKeyboardFocusVisible(backend)
    })
    expect(backend.classList.contains('is-preview')).toBe(true)

    // Mouse passes over another tile and leaves while keyboard owns preview
    dispatchPointerEvent(frontend, 'pointerenter', 'mouse')
    act(() => {
      vi.advanceTimersByTime(120)
    })
    expect(backend.classList.contains('is-preview')).toBe(true)
    expect(frontend.classList.contains('is-preview')).toBe(false)

    // Mouse leaves -> must NOT clear keyboard preview and must clear stale hover state
    dispatchPointerEvent(frontend, 'pointerleave', 'mouse')
    dispatchPointerEvent(backend, 'pointerleave', 'mouse')
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(backend.classList.contains('is-preview')).toBe(true)

    // Blur clears keyboard ownership cleanly with zero ghost hover on Frontend
    fireEvent.blur(backend)
    expect(backend.classList.contains('is-preview')).toBe(false)
    expect(frontend.classList.contains('is-preview')).toBe(false)
  })

  it('bridges rapid gap crossing between tiles without collapsing and cancels abandoned hovers', () => {
    vi.useFakeTimers()
    stubMatchMedia(true)

    render(<StackRoom active lang="en" content={ROOM_REGISTRY.stack.content} />)
    const frontend = screen.getByRole('button', { name: 'Frontend' })
    const backend = screen.getByRole('button', { name: 'Backend' })
    const data = screen.getByRole('button', { name: 'Data & Storage' })

    // Hover Frontend -> opens at 90ms
    dispatchPointerEvent(frontend, 'pointerenter', 'mouse')
    act(() => {
      vi.advanceTimersByTime(90)
    })
    expect(frontend.classList.contains('is-preview')).toBe(true)

    // Leave Frontend and cross gap within 100ms into Backend
    dispatchPointerEvent(frontend, 'pointerleave', 'mouse')
    act(() => {
      vi.advanceTimersByTime(50)
    })
    expect(frontend.classList.contains('is-preview')).toBe(true)

    dispatchPointerEvent(backend, 'pointerenter', 'mouse')
    // Wait 50ms -> original 100ms close timer was cancelled, Backend open timer still pending
    act(() => {
      vi.advanceTimersByTime(50)
    })
    expect(frontend.classList.contains('is-preview')).toBe(true)
    expect(backend.classList.contains('is-preview')).toBe(false)

    // Rapidly move from Backend to Data before Backend's 90ms fires
    dispatchPointerEvent(backend, 'pointerleave', 'mouse')
    act(() => {
      vi.advanceTimersByTime(20)
    })
    dispatchPointerEvent(data, 'pointerenter', 'mouse')
    act(() => {
      vi.advanceTimersByTime(90)
    })
    expect(data.classList.contains('is-preview')).toBe(true)
    expect(backend.classList.contains('is-preview')).toBe(false)
    expect(frontend.classList.contains('is-preview')).toBe(false)

    // Leaving Data completely closes preview after 100ms
    dispatchPointerEvent(data, 'pointerleave', 'mouse')
    act(() => {
      vi.advanceTimersByTime(99)
    })
    expect(data.classList.contains('is-preview')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(data.classList.contains('is-preview')).toBe(false)
  })

  it('dismisses active preview on Escape without triggering global window Escape shortcut', () => {
    vi.useFakeTimers()
    stubMatchMedia(true)

    const globalEscapeTriggered = vi.fn()
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === 'Escape') {
        globalEscapeTriggered()
      }
    }
    window.addEventListener('keydown', onWindowKeyDown)

    try {
      render(<StackRoom active lang="en" content={ROOM_REGISTRY.stack.content} />)
      const frontend = screen.getByRole('button', { name: 'Frontend' })

      dispatchPointerEvent(frontend, 'pointerenter', 'mouse')
      act(() => {
        vi.advanceTimersByTime(90)
      })
      expect(frontend.classList.contains('is-preview')).toBe(true)

      // First Escape dismisses preview in place without reaching Home router
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        )
      })
      expect(frontend.classList.contains('is-preview')).toBe(false)
      expect(globalEscapeTriggered).not.toHaveBeenCalled()

      // Second Escape with no preview or modal propagates cleanly to window router
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        )
      })
      expect(globalEscapeTriggered).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('keydown', onWindowKeyDown)
    }
  })

  it('opens modal cleanly (clearing preview + timers), closes on Escape without Home navigation, and restores focus to trigger card', () => {
    vi.useFakeTimers()
    stubMatchMedia(true)

    const globalEscapeTriggered = vi.fn()
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === 'Escape') {
        globalEscapeTriggered()
      }
    }
    window.addEventListener('keydown', onWindowKeyDown)

    try {
      render(<StackRoom active lang="en" content={ROOM_REGISTRY.stack.content} />)
      const frontend = screen.getByRole('button', { name: 'Frontend' })
      const backend = screen.getByRole('button', { name: 'Backend' })

      // Start pending hover on Backend, then open Frontend modal
      dispatchPointerEvent(backend, 'pointerenter', 'mouse')
      fireEvent.click(frontend)

      const dialog = screen.getByRole('dialog', { name: 'Frontend' })
      expect(dialog.hasAttribute('open')).toBe(true)
      expect(frontend.classList.contains('is-preview')).toBe(false)

      // Pending Backend hover must stay cancelled while modal is open
      act(() => {
        vi.advanceTimersByTime(250)
      })
      expect(backend.classList.contains('is-preview')).toBe(false)

      // Move focus to close button inside dialog, then press Escape
      const closeBtn = within(dialog).getByRole('button', { name: 'Close toolkit details' })
      closeBtn.focus()
      expect(document.activeElement).toBe(closeBtn)

      fireEvent.keyDown(dialog, { key: 'Escape', bubbles: true, cancelable: true })

      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(frontend)
      expect(globalEscapeTriggered).not.toHaveBeenCalled()

      // Closing via close button also restores focus to the trigger card cleanly
      fireEvent.click(backend)
      const secondDialog = screen.getByRole('dialog', { name: 'Backend' })
      const secondCloseBtn = within(secondDialog).getByRole('button', {
        name: 'Close toolkit details',
      })
      secondCloseBtn.focus()
      fireEvent.click(secondCloseBtn)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(backend)
    } finally {
      window.removeEventListener('keydown', onWindowKeyDown)
    }
  })

  it('ignores touch pointerType for hover previews', () => {
    vi.useFakeTimers()
    stubMatchMedia(true)

    render(<StackRoom active lang="en" content={ROOM_REGISTRY.stack.content} />)
    const frontend = screen.getByRole('button', { name: 'Frontend' })

    dispatchPointerEvent(frontend, 'pointerenter', 'touch')
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(frontend.classList.contains('is-preview')).toBe(false)
  })

  it('discards pending hover when the room is closed and quickly reopened', () => {
    vi.useFakeTimers()
    stubMatchMedia(true)
    const content = ROOM_REGISTRY.stack.content
    const { rerender } = render(<StackRoom active lang="en" content={content} />)
    const frontend = screen.getByRole('button', { name: 'Frontend' })
    dispatchPointerEvent(frontend, 'pointerenter', 'mouse')
    rerender(<StackRoom active={false} lang="en" content={content} />)
    rerender(<StackRoom active lang="en" content={content} />)
    act(() => { vi.advanceTimersByTime(200) })
    expect(frontend.classList.contains('is-preview')).toBe(false)
  })

  it('clears preview and cancels pending hover when viewport drops below 701px', () => {
    vi.useFakeTimers()
    const media = stubMatchMedia(true)

    render(<StackRoom active lang="en" content={ROOM_REGISTRY.stack.content} />)
    const frontend = screen.getByRole('button', { name: 'Frontend' })
    const backend = screen.getByRole('button', { name: 'Backend' })

    // Open keyboard preview, then shrink below 701px
    act(() => {
      triggerKeyboardFocusVisible(frontend)
    })
    expect(frontend.classList.contains('is-preview')).toBe(true)

    act(() => {
      media.setMatches(false)
    })
    expect(frontend.classList.contains('is-preview')).toBe(false)

    // Pending hover timer started on wide viewport is cancelled if viewport shrinks before 90ms
    act(() => {
      media.setMatches(true)
    })
    dispatchPointerEvent(backend, 'pointerenter', 'mouse')
    act(() => {
      vi.advanceTimersByTime(45)
      media.setMatches(false)
    })
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(backend.classList.contains('is-preview')).toBe(false)

    // While narrow (< 701px), hover and focus do not activate preview
    dispatchPointerEvent(backend, 'pointerenter', 'mouse')
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(backend.classList.contains('is-preview')).toBe(false)

    act(() => {
      triggerKeyboardFocusVisible(backend)
    })
    expect(backend.classList.contains('is-preview')).toBe(false)
  })

  it('clears preview, cancels timers, and closes modal without stealing focus when leaving the room (active=false)', () => {
    vi.useFakeTimers()
    stubMatchMedia(true)

    const content = ROOM_REGISTRY.stack.content
    const { rerender } = render(<StackRoom active lang="en" content={content} />)
    const frontend = screen.getByRole('button', { name: 'Frontend' })
    const backend = screen.getByRole('button', { name: 'Backend' })

    // Active preview clears on leaving room
    dispatchPointerEvent(frontend, 'pointerenter', 'mouse')
    act(() => {
      vi.advanceTimersByTime(90)
    })
    expect(frontend.classList.contains('is-preview')).toBe(true)

    rerender(<StackRoom active={false} lang="en" content={content} />)
    expect(frontend.classList.contains('is-preview')).toBe(false)

    // Re-enter room, open modal + start focus elsewhere, then leave room
    rerender(<StackRoom active lang="en" content={content} />)
    fireEvent.click(backend)
    expect(screen.getByRole('dialog', { name: 'Backend' })).toBeTruthy()

    const externalEl = document.createElement('button')
    document.body.append(externalEl)
    externalEl.focus()
    expect(document.activeElement).toBe(externalEl)

    rerender(<StackRoom active={false} lang="en" content={content} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(externalEl)
    externalEl.remove()
  })
})
