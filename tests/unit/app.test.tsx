import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '@/App'
import { ROOM_REGISTRY, UI_COPY, t } from '@/domain'

const fonts = document.createElement('link')
fonts.id = 'room-fonts'
fonts.dataset.href = 'data:text/css,/* room fonts */'

beforeEach(() => {
  // Exercise the same fallback as a browser with graphics acceleration disabled.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  document.head.append(fonts)
})

afterEach(() => {
  cleanup()
  fonts.remove()
  fonts.removeAttribute('href')
  window.history.replaceState(null, '', '/')
  document.title = ''
  vi.restoreAllMocks()
})

it('loads the room fonts on first entry and keeps one skip target while sliding between rooms', () => {
  window.history.replaceState(null, '', '/?lang=en')
  const { container } = render(<App />)
  expect(document.title).toBe(t(UI_COPY.siteTitle, 'en'))
  expect(fonts.hasAttribute('href')).toBe(false)
  expect(container.querySelector('.room-content')).toBeNull()

  const stack = ROOM_REGISTRY.stack
  fireEvent.keyDown(screen.getByRole('button', { name: `${t(stack.label, 'en')} — ${t(stack.previewSub, 'en')}` }), { key: 'Enter' })
  expect(window.location.hash).toBe('#stack')
  expect(fonts.getAttribute('href')).toBe(fonts.dataset.href)
  const first = document.getElementById('room-heading')!
  expect(first.textContent).toBe(t(stack.content.title, 'en'))

  const about = ROOM_REGISTRY.about
  fireEvent.click(screen.getByRole('button', { name: `${t(about.label, 'en')} — ${t(about.previewSub, 'en')}` }))
  expect(window.location.hash).toBe('#about')
  expect(first.isConnected).toBe(true)
  expect(container.querySelectorAll('#room-heading')).toHaveLength(1)
  fireEvent.click(screen.getByRole('link', { name: t(UI_COPY.skipToContent, 'en') }))
  expect(document.activeElement).toBe(document.getElementById('room-heading'))
})

it('opens a bookmarked room in the requested language, then restores the home title and URL', () => {
  window.history.replaceState(null, '', '/?lang=zh#stack')
  render(<App />)
  const site = t(UI_COPY.siteTitle, 'zh')
  expect(document.title).toBe(`${t(ROOM_REGISTRY.stack.label, 'zh')} · ${site}`)
  expect(document.getElementById('room-heading')?.textContent).toBe(t(ROOM_REGISTRY.stack.content.title, 'zh'))
  expect(fonts.getAttribute('href')).toBe(fonts.dataset.href)
  fireEvent.click(document.getElementById('logo')!)
  expect(window.location.hash).toBe('')
  expect(window.location.search).toBe('?lang=zh')
  expect(document.title).toBe(site)
  expect(document.getElementById('room-heading')).toBeNull()
  expect(fonts.getAttribute('href')).toBe(fonts.dataset.href)
})
