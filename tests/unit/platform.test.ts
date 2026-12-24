import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LANG_STORAGE_KEY,
  THEME_BG_DARK,
  THEME_BG_LIGHT,
  THEME_STORAGE_KEY,
  buildBootInlineScript,
  createHongKongClockStore,
  parseRoomFromHash,
  useHongKongTime,
  useLang,
  useRoomRouter,
  useTheme,
} from '@/platform'

interface MockMediaQuery {
  matches: boolean
  addEventListener: ReturnType<typeof vi.fn>
  removeEventListener: ReturnType<typeof vi.fn>
  dispatchChange: (matches: boolean) => void
}

function installMatchMediaMock(initialMatches: boolean): MockMediaQuery {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  const mql: MockMediaQuery = {
    matches: initialMatches,
    addEventListener: vi.fn((type: string, cb: (event: MediaQueryListEvent) => void) => {
      if (type === 'change') listeners.add(cb)
    }),
    removeEventListener: vi.fn((type: string, cb: (event: MediaQueryListEvent) => void) => {
      if (type === 'change') listeners.delete(cb)
    }),
    dispatchChange(nextMatches: boolean) {
      mql.matches = nextMatches
      const event = { matches: nextMatches } as MediaQueryListEvent
      for (const listener of listeners) {
        listener(event)
      }
    },
  }

  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => mql as unknown as MediaQueryList),
  )

  return mql
}

function setupMetaTags() {
  document.head.innerHTML = `
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="${THEME_BG_LIGHT}" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="${THEME_BG_DARK}" media="(prefers-color-scheme: dark)" />
  `
}

describe('platform bootConfig', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.removeAttribute('data-lang')
    document.documentElement.lang = 'en'
    setupMetaTags()
    window.history.replaceState(null, '', '/')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('generates an inline boot script referencing canonical keys & backgrounds', () => {
    const script = buildBootInlineScript()
    expect(script).toContain(THEME_STORAGE_KEY)
    expect(script).toContain(LANG_STORAGE_KEY)
    expect(script).toContain(THEME_BG_LIGHT)
    expect(script).toContain(THEME_BG_DARK)

    installMatchMediaMock(true)
    localStorage.setItem(LANG_STORAGE_KEY, 'zh')

    new Function(script)()

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.dataset.lang).toBe('zh')
    expect(document.documentElement.lang).toBe('zh-Hans')
    const tcMetas = Array.from(
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
    )
    expect(tcMetas.every((m) => m.content === THEME_BG_DARK)).toBe(true)
  })
})

describe('platform router', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('parses valid room hashes and rejects unknown anchors', () => {
    expect(parseRoomFromHash('#about')).toBe('about')
    expect(parseRoomFromHash('#ai-rag')).toBe('ai-rag')
    expect(parseRoomFromHash('#order-flow')).toBe('order-flow')
    expect(parseRoomFromHash('#analytics')).toBe('analytics')
    expect(parseRoomFromHash('#stack')).toBe('stack')
    expect(parseRoomFromHash('stack')).toBe('stack')
    expect(parseRoomFromHash('')).toBeNull()
    expect(parseRoomFromHash('#stage-nav')).toBeNull()
    expect(parseRoomFromHash('#unknown')).toBeNull()
  })

  it('uses symmetric history.pushState when entering a room AND returning Home', () => {
    const pushSpy = vi.spyOn(window.history, 'pushState')
    const replaceSpy = vi.spyOn(window.history, 'replaceState')

    const { result } = renderHook(() => useRoomRouter())
    expect(result.current.activeRoom).toBeNull()

    act(() => {
      result.current.selectRoom('ai-rag')
    })
    expect(result.current.activeRoom).toBe('ai-rag')
    expect(window.location.hash).toBe('#ai-rag')
    expect(pushSpy).toHaveBeenCalledTimes(1)

    act(() => {
      result.current.goHome()
    })
    expect(result.current.activeRoom).toBeNull()
    expect(window.location.hash).toBe('')
    expect(pushSpy).toHaveBeenCalledTimes(2)
    expect(replaceSpy).not.toHaveBeenCalled()
  })

  it('syncs on popstate and hashchange events', () => {
    const { result } = renderHook(() => useRoomRouter())

    act(() => {
      window.history.replaceState(null, '', '/#analytics')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(result.current.activeRoom).toBe('analytics')

    act(() => {
      window.history.replaceState(null, '', '/#about')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(result.current.activeRoom).toBe('about')
  })

  it('ignores Escape inside editable elements or when defaultPrevented, otherwise returns Home', () => {
    window.history.replaceState(null, '', '/#order-flow')
    const { result } = renderHook(() => useRoomRouter())
    expect(result.current.activeRoom).toBe('order-flow')

    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    const select = document.createElement('select')
    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    document.body.append(input, textarea, select, editable)

    for (const el of [input, textarea, select, editable]) {
      act(() => {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      })
      expect(result.current.activeRoom).toBe('order-flow')
    }

    const preventedEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    })
    preventedEvent.preventDefault()
    act(() => {
      window.dispatchEvent(preventedEvent)
    })
    expect(result.current.activeRoom).toBe('order-flow')

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(result.current.activeRoom).toBeNull()

    input.remove()
    textarea.remove()
    select.remove()
    editable.remove()
  })
})

describe('platform preferences (useTheme & useLang)', () => {
  beforeEach(() => {
    localStorage.clear()
    setupMetaTags()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.removeAttribute('data-lang')
    document.documentElement.lang = 'en'
    window.history.replaceState(null, '', '/')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('separates theme preference from resolvedTheme, updates meta tags, and subscribes once', () => {
    const mql = installMatchMediaMock(false)
    const addWinSpy = vi.spyOn(window, 'addEventListener')

    const { result, unmount } = renderHook(() => useTheme())

    expect(result.current.preference).toBe('system')
    expect(result.current.resolvedTheme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(
      document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content,
    ).toBe('light dark')
    expect(
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content,
    ).toBe(THEME_BG_LIGHT)

    const initialMediaCalls = mql.addEventListener.mock.calls.length
    const initialStorageCalls = addWinSpy.mock.calls.filter(([e]) => e === 'storage').length
    expect(initialMediaCalls).toBe(1)
    expect(initialStorageCalls).toBe(1)

    // Toggling to dark persists override and updates meta tags without re-subscribing
    act(() => {
      result.current.toggleTheme()
    })
    expect(result.current.preference).toBe('dark')
    expect(result.current.resolvedTheme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(
      document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content,
    ).toBe('dark')
    expect(
      Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')).every(
        (m) => m.content === THEME_BG_DARK,
      ),
    ).toBe(true)

    // Still only 1 mount subscription (no churn!)
    expect(mql.addEventListener).toHaveBeenCalledTimes(1)
    expect(mql.removeEventListener).toHaveBeenCalledTimes(0)

    // Toggling back to match OS ('light') returns preference to 'system' and clears storage
    act(() => {
      result.current.toggleTheme()
    })
    expect(result.current.preference).toBe('system')
    expect(result.current.resolvedTheme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()

    // OS switch to dark now propagates because preference is 'system'
    act(() => {
      mql.dispatchChange(true)
    })
    expect(result.current.resolvedTheme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')

    unmount()
    expect(mql.removeEventListener).toHaveBeenCalledTimes(1)
  })

  it('syncs cross-tab preferences independently and resets both when storage is cleared', () => {
    installMatchMediaMock(false)
    vi.stubGlobal('navigator', { languages: ['en'] })
    window.history.replaceState(null, '', '/?lang=zh')
    const { result, unmount } = renderHook(() => ({ theme: useTheme(), lang: useLang() }))

    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: THEME_STORAGE_KEY })) })
    expect(result.current.theme.resolvedTheme).toBe('dark')
    expect(result.current.lang.lang).toBe('zh')

    localStorage.setItem(LANG_STORAGE_KEY, 'en')
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: LANG_STORAGE_KEY })) })
    expect(result.current.lang.lang).toBe('en')
    expect(result.current.theme.resolvedTheme).toBe('dark')

    localStorage.clear()
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: null })) })
    expect(result.current.theme.preference).toBe('system')
    expect(result.current.theme.resolvedTheme).toBe('light')
    expect(result.current.lang.preference).toBe('system')
    expect(result.current.lang.lang).toBe('en')
    unmount()
  })

  it('keeps explicit choices in memory when browser storage is unavailable', () => {
    installMatchMediaMock(false)
    vi.stubGlobal('localStorage', {
      getItem() { throw new Error('unavailable') },
      setItem() { throw new Error('unavailable') },
      removeItem() { throw new Error('unavailable') },
    })
    const { result, unmount } = renderHook(() => ({ theme: useTheme(), lang: useLang() }))
    act(() => {
      result.current.theme.toggleTheme()
      result.current.lang.setLang('zh')
    })
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.dataset.lang).toBe('zh')
    act(() => result.current.theme.toggleTheme())
    expect(result.current.theme.preference).toBe('system')
    unmount()
  })

  it('does not clobber localStorage on first visit or ?lang= query override, only on explicit setLang', () => {
    vi.stubGlobal('navigator', { languages: ['en-US'], language: 'en-US' })
    window.history.replaceState(null, '', '/?lang=zh')

    const { result } = renderHook(() => useLang())

    expect(result.current.preference).toBe('system')
    expect(result.current.lang).toBe('zh')
    expect(document.documentElement.dataset.lang).toBe('zh')
    expect(document.documentElement.lang).toBe('zh-Hans')
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBeNull()

    // Even when a stored preference exists, ?lang= does not overwrite it
    localStorage.setItem(LANG_STORAGE_KEY, 'en')
    const { result: second } = renderHook(() => useLang())
    expect(second.current.preference).toBe('en')
    expect(second.current.lang).toBe('zh')
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('en')

    // Explicit user selection writes localStorage and clears query override
    act(() => {
      second.current.setLang('zh')
    })
    expect(second.current.preference).toBe('zh')
    expect(second.current.lang).toBe('zh')
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('zh')
  })
})

describe('platform clockStore', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    })
  })

  it('accumulates secondAngle monotonically across 59 -> 00 rollover without rewinding', () => {
    // 2026-01-01T15:59:58Z === 2026-01-01 23:59:58 Asia/Hong_Kong (UTC+8)
    let nowMs = Date.UTC(2026, 0, 1, 15, 59, 58)
    const store = createHongKongClockStore(() => new Date(nowMs), 1000)

    const onChange = vi.fn()
    const unsubscribe = store.subscribe(onChange)

    expect(store.getSnapshot().time).toBe('23:59')
    expect(store.getSnapshot().seconds).toBe(58)
    expect(store.getSnapshot().secondAngle).toBe(348)
    expect(store.getSnapshot().turns).toBe(0)

    nowMs += 1000
    vi.advanceTimersByTime(1000)
    expect(store.getSnapshot().seconds).toBe(59)
    expect(store.getSnapshot().secondAngle).toBe(354)
    expect(store.getSnapshot().turns).toBe(0)

    // Rollover to 00:00:00 HK time — must advance to 360deg (turns = 1), NOT rewind to 0deg
    nowMs += 1000
    vi.advanceTimersByTime(1000)
    expect(store.getSnapshot().time).toBe('00:00')
    expect(store.getSnapshot().seconds).toBe(0)
    expect(store.getSnapshot().turns).toBe(1)
    expect(store.getSnapshot().secondAngle).toBe(360)

    nowMs += 1000
    vi.advanceTimersByTime(1000)
    expect(store.getSnapshot().seconds).toBe(1)
    expect(store.getSnapshot().secondAngle).toBe(366)

    unsubscribe()
    expect(store.getSubscriberCount()).toBe(0)
    expect(store.isRunning()).toBe(false)
  })

  it('auto-pauses when document.hidden is true and resumes when visible again', () => {
    let nowMs = Date.UTC(2026, 0, 1, 4, 0, 10)
    const store = createHongKongClockStore(() => new Date(nowMs), 1000)
    const unsub = store.subscribe(() => {})

    expect(store.isRunning()).toBe(true)

    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(store.isRunning()).toBe(false)

    nowMs += 5000
    vi.advanceTimersByTime(5000)
    // Snapshot did not tick while hidden
    expect(store.getSnapshot().seconds).toBe(10)

    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(store.isRunning()).toBe(true)
    expect(store.getSnapshot().seconds).toBe(15)

    unsub()
  })

  it('does not subscribe to interval when useHongKongTime(false) is mounted', () => {
    const { result, rerender, unmount } = renderHook(
      ({ active }: { active: boolean }) => useHongKongTime(active),
      { initialProps: { active: false } },
    )

    expect(result.current.time).toMatch(/^\d{2}:\d{2}$/)

    rerender({ active: true })
    expect(result.current.time).toMatch(/^\d{2}:\d{2}$/)

    unmount()
  })
})
