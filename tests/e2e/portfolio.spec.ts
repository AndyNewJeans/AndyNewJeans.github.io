import { expect, test, type Page } from '@playwright/test'
import { ROOM_IDS } from '../../src/domain/roomIds'

interface ErrorMonitor {
  readonly consoleErrors: string[]
  readonly cspConsoleWarnings: string[]
  readonly pageErrors: string[]
  assertClean: () => Promise<void>
}

async function attachErrorMonitor(page: Page): Promise<ErrorMonitor> {
  const consoleErrors: string[] = []
  const cspConsoleWarnings: string[] = []
  const pageErrors: string[] = []

  await page.addInitScript(() => {
    const violations: string[] = []
    ;(window as unknown as { cspViolationsLog: string[] }).cspViolationsLog = violations
    window.addEventListener('securitypolicyviolation', (event) => {
      violations.push(
        `${event.violatedDirective} blocked ${event.blockedURI || 'inline'} (${event.disposition})`,
      )
    })
  })

  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error') {
      consoleErrors.push(text)
    } else if (
      msg.type() === 'warning' &&
      /content security policy/i.test(text)
    ) {
      cspConsoleWarnings.push(text)
    }
  })
  page.on('pageerror', (err) => {
    pageErrors.push(String(err))
  })

  return {
    consoleErrors,
    cspConsoleWarnings,
    pageErrors,
    async assertClean() {
      const domCspViolations = await page.evaluate(
        () => (window as unknown as { cspViolationsLog?: string[] }).cspViolationsLog ?? [],
      )
      expect(domCspViolations).toEqual([])
      expect(cspConsoleWarnings).toEqual([])
      expect(consoleErrors).toEqual([])
      expect(pageErrors).toEqual([])
    },
  }
}

async function verifyWiredGlassCanvasNonBlank(page: Page) {
  const canvas = page.locator('.glass-pane-canvas')
  await expect(canvas).toBeVisible()

  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.width).toBeGreaterThan(200)
  expect(box!.height).toBeGreaterThan(200)

  const sampleCanvas = () => canvas.evaluate(async (el: HTMLCanvasElement) => {
    await new Promise<number>(resolve => requestAnimationFrame(resolve))
    const { width, height } = el
    if (!width || !height) return { width, height, nonZeroAlpha: 0, distinctBuckets: 0 }
    const sample = document.createElement('canvas')
    sample.width = sample.height = 64
    const ctx = sample.getContext('2d')!
    ctx.drawImage(el, 0, 0, 64, 64)
    const { data } = ctx.getImageData(0, 0, 64, 64)
    let nonZeroAlpha = 0
    const buckets = new Set<number>()
    // Sample every fourth pixel and keep the high four bits of each color.
    for (let i = 0; i < data.length; i += 16) {
      if (data[i + 3]! > 0) nonZeroAlpha++
      buckets.add(((data[i]! >> 4) << 8) | ((data[i + 1]! >> 4) << 4) | (data[i + 2]! >> 4))
    }
    return { width, height, nonZeroAlpha, distinctBuckets: buckets.size }
  })

  await expect
    .poll(async () => (await sampleCanvas()).distinctBuckets, { timeout: 10_000 })
    .toBeGreaterThan(2)

  const stats = await sampleCanvas()
  expect(stats.width).toBeGreaterThan(0)
  expect(stats.height).toBeGreaterThan(0)
  expect(stats.nonZeroAlpha).toBeGreaterThan(0)
  expect(stats.distinctBuckets).toBeGreaterThan(2)
}

async function openRoomViaToy(page: Page, roomId: (typeof ROOM_IDS)[number]) {
  const toyButton = page.locator(`.glass-block-item.toy-${roomId} .glass-block-lens`)
  await expect(toyButton).toBeVisible()
  await toyButton.click()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', roomId)
  await expect(page).toHaveURL(new RegExp(`#${roomId}$`))
  await expect(page.locator('.room.active.settled')).toBeVisible()
  await expect(page.locator('#room-heading')).toBeVisible()
}

async function runPortfolioSmoke(page: Page, viewport: { width: number; height: number }) {
  const monitor = await attachErrorMonitor(page)

  await page.setViewportSize(viewport)
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  // Verify live production SHA-256 CSP meta tag is active
  const cspContent = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content')
  expect(cspContent).toContain("script-src 'self' 'sha256-")
  expect(cspContent).not.toContain("'unsafe-inline' 'sha256-")
  expect(cspContent).toContain("font-src 'self';")
  expect(cspContent).not.toMatch(/fonts\.(googleapis|gstatic)\.com/)

  // 1. Verify home stage & non-blank WebGL2 wired glass canvas
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')
  await verifyWiredGlassCanvasNonBlank(page)
  await expect(page.locator('.window-charm .charm-face')).toHaveCount(5)

  await expect(page.locator('.room .room-content')).toHaveCount(0)

  // The visible glass, pointer area and toy coordinates share the full opening.
  const glass = page.locator('.glass-pane-canvas')
  const shell = page.locator('.optical-basin-shell')
  await expect.poll(async () => await glass.boundingBox()).toEqual(await shell.boundingBox())
  expect(await page.locator('#stage-nav').boundingBox()).toEqual(await shell.boundingBox())

  // 2. Toggle Day <-> Night mode
  const initialTheme = await page.locator('html').getAttribute('data-theme')
  expect(initialTheme === 'light' || initialTheme === 'dark').toBe(true)

  const themeSwitch = page.getByRole('switch')
  await expect(themeSwitch).toBeVisible()
  await themeSwitch.click()
  const toggledTheme = initialTheme === 'dark' ? 'light' : 'dark'
  await expect(page.locator('html')).toHaveAttribute('data-theme', toggledTheme)

  await themeSwitch.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', initialTheme!)

  // 3. Toggle EN <-> ZH language
  await page.getByRole('radio', { name: '中' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'zh')
  await expect(page.locator('.stage-title')).toContainText('Andy')

  await page.getByRole('radio', { name: 'EN' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'en')
  await expect(page.locator('.stage-title')).toContainText("Hi, I'm Andy.")

  // 4. Open each of the 5 rooms and verify active room state
  for (const [index, roomId] of ROOM_IDS.entries()) {
    await openRoomViaToy(page, roomId)
    await expect(page.locator('.room .room-content')).toHaveCount(index + 1)
    const bounds = await glass.boundingBox()
    if (!bounds) throw new Error('Missing docked glass')
    if (viewport.width < 860 || roomId === 'about') {
      expect(bounds.y + bounds.height).toBeGreaterThan(viewport.height)
    } else if (roomId === 'stack') {
      expect(bounds.y).toBeLessThan(0)
    } else if (roomId === 'plotline') {
      expect(bounds.x).toBeLessThan(0)
    } else {
      expect(bounds.x + bounds.width).toBeGreaterThan(viewport.width)
    }
  }

  // 5. Return Home via brand logo
  await page.locator('#logo').click()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')
  // Sliding back to the existing basin must not replay its first-load fade.
  expect(await shell.evaluate(el => getComputedStyle(el).opacity)).toBe('1')

  await monitor.assertClean()
}

test('desktop 1280x800 smoke: canvas, CSP, theme, lang, and all 5 rooms', async ({ page }) => {
  await runPortfolioSmoke(page, { width: 1280, height: 800 })
})

test('mobile 390x844 smoke: canvas, CSP, theme, lang, and all 5 rooms', async ({ page }) => {
  await runPortfolioSmoke(page, { width: 390, height: 844 })
})

test('the contact font loads locally on the first About visit', async ({ page }) => {
  const fonts: string[] = []
  page.on('request', request => {
    if (request.resourceType() === 'font') fonts.push(request.url())
  })
  await page.goto('/?lang=zh#agents')
  await expect(page.locator('.room.active.settled')).toBeVisible()
  const contact = new URL('/fonts/jetbrains-mono-latin.woff2', page.url())
  expect(fonts).not.toContain(contact.href)

  await openRoomViaToy(page, 'about')
  await expect(page.locator('.about-role')).toHaveText('全栈开发工程师')
  await expect.poll(() => fonts).toContain(contact.href)
  await expect.poll(() => page.evaluate(() => document.fonts.check('12px "JetBrains Mono"'))).toBe(true)
  expect(fonts.every(url => new URL(url).origin === contact.origin)).toBe(true)
})

test('language keys and all five charms work while the glass lens loads', async ({ page }) => {
  const loading = Promise.withResolvers<void>()
  await page.route(/\/glass-lens-[^/]+\.js$/, async route => {
    await loading.promise
    await route.continue()
  })
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.glass-pane-canvas')).toHaveAttribute('data-webgl-active', 'true')
    await expect(page.locator('.charm-face:visible')).toHaveCount(5)
    await expect.poll(() => page.locator('.window-charm img').evaluateAll(images =>
      images.every(img => (img as HTMLImageElement).naturalWidth > 0),
    )).toBe(true)
    await page.getByRole('radio', { name: 'EN' }).press('ArrowRight')
    await expect(page.locator('html')).toHaveAttribute('data-lang', 'zh')
  } finally {
    loading.resolve()
  }
  await expect(page.locator('.chrome-lang-tabs canvas')).toBeAttached()
  await expect(page.getByRole('radio', { name: '中' })).toBeFocused()
  await expect(page.locator('.window-charm .charm-face')).toHaveCount(5)
  const mutations = await page.locator('#stage-nav').evaluate(async nav => {
    let count = 0
    const observer = new MutationObserver(records => { count += records.length })
    observer.observe(nav, {
      subtree: true, attributeFilter: ['data-docked', 'data-over-center', 'data-ready'],
    })
    for (let frame = 0; frame < 12; frame++) {
      await new Promise(requestAnimationFrame)
    }
    observer.disconnect()
    return count
  })
  expect(mutations).toBe(0)
})

test('a dark mobile refresh paints the basin while the main font is pending', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const fonts = Promise.withResolvers<void>()
  await page.route('**/fonts/plus-jakarta-sans-latin.woff2', async route => {
    await fonts.promise
    await route.continue()
  })
  try {
    await page.goto('/?lang=zh', { waitUntil: 'commit' })
    await expect(page.locator('.glass-pane-canvas')).toHaveAttribute('data-webgl-active', 'true')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('.stage-title')).toContainText('你好')
    const basin = page.locator('.optical-basin-shell')
    expect(await basin.evaluate(el => getComputedStyle(el).opacity)).toBe('1')
    expect(await basin.locator('.window-charm').evaluateAll(toys =>
      toys.map(toy => getComputedStyle(toy).opacity),
    )).toEqual(ROOM_IDS.map(() => '1'))
    await verifyWiredGlassCanvasNonBlank(page)
  } finally {
    fonts.resolve()
  }
  await page.waitForLoadState('load')
})

test('Toolkit shows tools on hover, switches previews, and dismisses in place', async ({ page }) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await openRoomViaToy(page, 'stack')
  const gallery = page.locator('.room.active .stack-gallery')
  await expect(gallery.getByRole('button')).toHaveCount(5)
  const frontend = gallery.getByRole('button', { name: 'Frontend' })
  await frontend.hover()
  await expect(frontend.getByText('TypeScript')).toBeVisible()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await gallery.getByRole('button', { name: 'AI & Integrations' }).hover()
  await expect(gallery.getByText('Anomaly Detection')).toBeVisible()
  await expect(frontend.getByText('TypeScript')).not.toBeVisible()
  await page.keyboard.press('Escape')
  await expect(gallery.getByText('Anomaly Detection')).not.toBeVisible()
  await expect(page).toHaveURL(/#stack$/)
  await frontend.hover()
  await expect(frontend.getByText('TypeScript')).toBeVisible()
  await page.locator('.stack-charm').hover()
  await expect(frontend.getByText('TypeScript')).not.toBeVisible()
  await monitor.assertClean()
})

test('skip link inside an active room focuses #room-heading without returning Home or mutating hash', async ({
  page,
}) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await openRoomViaToy(page, 'agents')

  // Move focus away to brand logo, then activate skip link
  await page.locator('#logo').focus()
  await page.locator('.skip-link').focus()
  await page.locator('.skip-link').click()

  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'agents')
  expect(await page.evaluate(() => window.location.hash)).toBe('#agents')
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('room-heading')

  await monitor.assertClean()
})

test('symmetric history Back/Forward: Home -> About -> Home -> Back returns to About', async ({
  page,
}) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')

  // Home -> About
  await openRoomViaToy(page, 'about')

  // About -> Home
  await page.locator('#logo').click()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')
  expect(await page.evaluate(() => window.location.hash)).toBe('')

  // Browser Back -> returns cleanly to About
  await page.goBack()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'about')
  await expect(page).toHaveURL(/#about$/)
  await expect(page.locator('.room.active.settled')).toBeVisible()

  // Browser Forward -> returns cleanly to Home
  await page.goForward()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')
  expect(await page.evaluate(() => window.location.hash)).toBe('')

  await monitor.assertClean()
})

test('About Copy action transitions GlassCopyAction cleanly and lazily loads toast notification under live CSP', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const monitor = await attachErrorMonitor(page)
  const toastChunkRequests: string[] = []

  page.on('request', (req) => {
    if (/glass-toast/i.test(req.url())) {
      toastChunkRequests.push(req.url())
    }
  })

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await verifyWiredGlassCanvasNonBlank(page)

  // Lazy toast bundle must NOT load on Home first paint
  expect(toastChunkRequests).toEqual([])
  await expect(page.locator('[data-glass-toast]')).toHaveCount(0)

  await openRoomViaToy(page, 'about')

  const githubCopyBtn = page.locator(
    '.room.active [data-copy-target="github"] .about-copy-btn',
  )
  await expect(githubCopyBtn).toBeVisible()
  await expect(githubCopyBtn).toHaveAttribute('data-state', 'idle')

  await githubCopyBtn.click()
  await expect(githubCopyBtn).toHaveAttribute('data-state', 'success')

  // Lazy toast chunk loads and renders the Liquid Glass toast notification cleanly
  await expect.poll(() => toastChunkRequests.length, { timeout: 10_000 }).toBeGreaterThan(0)
  const toastEl = page.locator('[data-glass-toast]').first()
  await expect(toastEl).toBeVisible({ timeout: 10_000 })
  await expect(toastEl).toContainText('https://github.com/AndyNewJeans')

  // Email mailto card + Email Copy action
  const emailLink = page.locator(
    '.room.active a[href="mailto:andy.chianghotin@gmail.com"]',
  )
  await expect(emailLink).toBeVisible()

  const emailCopyBtn = page.locator(
    '.room.active [data-copy-target="email"] .about-copy-btn',
  )
  await expect(emailCopyBtn).toBeVisible()
  await expect(emailCopyBtn).toHaveAttribute('data-state', 'idle')

  await emailCopyBtn.click()
  await expect(emailCopyBtn).toHaveAttribute('data-state', 'success')
  const emailToastEl = page.locator('[data-glass-toast]', {
    hasText: 'andy.chianghotin@gmail.com',
  })
  await expect(emailToastEl).toBeVisible({ timeout: 10_000 })
  await expect(emailToastEl).toContainText('Email copied')

  await monitor.assertClean()
})

test.describe('mobile copy notifications', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const [width, target] of [[375, 'email'], [320, 'github']] as const) {
    test(`keeps the ${target} toast and its close button on screen at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 })
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } })
      })
      await page.goto('/#about')
      await page.locator(`[data-copy-target="${target}"] .about-copy-btn`).tap()
      const toast = page.locator('[data-glass-toast]').first()
      await expect(toast).toBeInViewport({ ratio: 1 })
      const description = toast.locator('[data-slot="toast-description"]')
      await expect(description).toContainText(
        target === 'email' ? 'andy.chianghotin@gmail.com' : 'https://github.com/AndyNewJeans',
      )
      expect(await description.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
      const close = toast.getByRole('button', { name: 'Close' })
      await expect(close).toBeInViewport({ ratio: 1 })
      await close.tap()
      await expect(toast).toBeHidden()
    })
  }
})

test('Case Study scrolling advances the continuous SVG progress-thread rail runner cleanly', async ({
  page,
}) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await openRoomViaToy(page, 'agents')

  const readRailMetrics = () =>
    page.evaluate(() => {
      const activeRoom = document.querySelector('.room.active')
      const scroller = activeRoom?.querySelector<HTMLElement>('.room-scroll')
      const fillLine = activeRoom?.querySelector<SVGLineElement>('.rail-fill')
      const runner = activeRoom?.querySelector<HTMLElement>('.rail-runner')
      const currentJump = activeRoom?.querySelector<HTMLButtonElement>(
        '.rail-jump[aria-current="location"]',
      )
      const y1 = Number(fillLine?.getAttribute('y1') ?? '0')
      const y2 = Number(fillLine?.getAttribute('y2') ?? '0')
      const transform = runner?.style.transform ?? ''
      const match = /translate3d\([^,]+,\s*([-\d.]+)px/.exec(transform)
      const runnerY = match ? Number(match[1]) : NaN
      return {
        scrollTop: scroller?.scrollTop ?? 0,
        maxScroll: scroller ? scroller.scrollHeight - scroller.clientHeight : 0,
        y1,
        y2,
        runnerY,
        activeLabel: currentJump?.textContent?.trim() ?? '',
      }
    })

  // Wait for initial rail geometry measurement
  await expect.poll(async () => (await readRailMetrics()).y1).toBeGreaterThan(0)
  const initial = await readRailMetrics()
  expect(initial.maxScroll).toBeGreaterThan(100)
  expect(initial.activeLabel).toBe('Files')

  // Scroll smoothly halfway down to verify continuous mid-track progress
  await page.evaluate(() => {
    const scroller = document.querySelector<HTMLElement>('.room.active .room-scroll')
    if (scroller) {
      scroller.scrollTop = Math.round((scroller.scrollHeight - scroller.clientHeight) * 0.5)
      scroller.dispatchEvent(new Event('scroll'))
    }
  })

  await expect
    .poll(async () => (await readRailMetrics()).y2)
    .toBeGreaterThan(initial.y2 + 10)
  const mid = await readRailMetrics()
  expect(mid.runnerY).toBeGreaterThan(initial.runnerY + 10)
  expect(Math.abs(mid.y2 - mid.runnerY)).toBeLessThan(1.5)

  // Scroll to bottom and verify rail runner advances to the final stop
  await page.evaluate(() => {
    const scroller = document.querySelector<HTMLElement>('.room.active .room-scroll')
    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight
      scroller.dispatchEvent(new Event('scroll'))
    }
  })

  await expect
    .poll(async () => (await readRailMetrics()).y2)
    .toBeGreaterThan(mid.y2 + 10)
  const end = await readRailMetrics()
  expect(end.runnerY).toBeGreaterThan(mid.runnerY + 10)
  expect(Math.abs(end.y2 - end.runnerY)).toBeLessThan(1.5)
  expect(end.activeLabel).toBe('Notes')

  await monitor.assertClean()
})

test('404 page renders cleanly under its own strict SHA-256 CSP with zero violations', async ({
  page,
}) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/404.html?lang=zh', { waitUntil: 'domcontentloaded' })

  const cspContent = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content')
  expect(cspContent).toContain("script-src 'self' 'sha256-")
  expect(cspContent).not.toContain("'unsafe-inline' 'sha256-")
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'zh')
  await expect(page).toHaveTitle('404 — 页面未找到 · Andy')

  await monitor.assertClean()
})

test('CSS layer cascade keeps app styles above Tailwind Preflight even after liquid-glass mounts', async ({
  page,
}) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/?lang=en', { waitUntil: 'domcontentloaded' })
  await verifyWiredGlassCanvasNonBlank(page)

  const heroFontPx = await page
    .locator('.stage-title')
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(heroFontPx).toBeGreaterThanOrEqual(48)

  await openRoomViaToy(page, 'agents')
  const metrics = await page.evaluate(() => {
    const active = document.querySelector('.room.active')
    const card = active?.querySelector<HTMLElement>('.studio-card')
    const wordmark = active?.querySelector<HTMLElement>('.case-wordmark')
    const film = active?.querySelector<HTMLElement>('.story-film')
    const rail = active?.querySelector<HTMLElement>('.rail-jump')
    return {
      cardPadTop: card ? parseFloat(getComputedStyle(card).paddingTop) : 0,
      wordmarkFont: wordmark ? parseFloat(getComputedStyle(wordmark).fontSize) : 0,
      filmPadLeft: film ? parseFloat(getComputedStyle(film).paddingLeft) : 0,
      railPadLeft: rail ? parseFloat(getComputedStyle(rail).paddingLeft) : 0,
    }
  })

  expect(metrics.cardPadTop).toBeGreaterThanOrEqual(24)
  expect(metrics.wordmarkFont).toBeGreaterThanOrEqual(30)
  expect(metrics.filmPadLeft).toBeGreaterThanOrEqual(9)
  expect(metrics.railPadLeft).toBeGreaterThanOrEqual(34)

  await monitor.assertClean()
})

test('dragging swings both hinges, pins the cup on release and respects reduced motion', async ({ page }) => {
  const monitor = await attachErrorMonitor(page)
  await page.goto('/')
  const charm = page.locator('.toy-agents button')
  await expect(charm.locator('.charm-face')).toBeVisible()
  const box = await charm.boundingBox()
  if (!box) throw new Error('Missing Agents charm')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const cup = charm.locator('.charm-cup')
  const tilt = () => cup.evaluate(el => {
    const matrix = new DOMMatrix(getComputedStyle(el).transform)
    return Math.hypot(matrix.m13, matrix.m23)
  })
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 4, y - 1)
  await page.waitForTimeout(90)
  expect((await charm.boundingBox())?.x).toBe(box.x)
  expect(await tilt()).toBe(0)
  await page.mouse.move(x + 115, y - 95, { steps: 8 })
  await expect(page.locator('.toy-agents.is-dragging')).toBeVisible()
  await expect.poll(tilt).toBeGreaterThan(0.25)
  await expect.poll(async () => (await charm.boundingBox())?.x).toBeGreaterThan(box.x + 90)
  expect(await tilt()).toBeLessThan(0.42)
  await expect.poll(() => charm.evaluate(el => {
    const relativeAngle = (selector: string) => {
      const node = el.querySelector(selector)!
      return Math.abs(new DOMMatrix(getComputedStyle(node).transform).b)
    }
    return Math.min(relativeAngle('.charm-suspension'), relativeAngle('.charm-face'))
  })).toBeGreaterThan(0.0001)
  await page.mouse.up()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room','home')
  const release = await charm.boundingBox()
  await expect.poll(tilt).toBe(0)
  await expect.poll(() => cup.evaluate(el => el.closest<HTMLElement>('.glass-block-item')!.style.getPropertyValue('--rise'))).toBe('')
  expect(await charm.boundingBox()).toEqual(release)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(charm.locator('.charm-suspension')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
  await expect(page.locator('.charm-face:visible')).toHaveCount(5)
  expect(await page.locator('.charm-face').evaluateAll(images =>
    images.every(img => (img as HTMLImageElement).naturalWidth > 0),
  )).toBe(true)
  await charm.press('Enter')
  await expect(page).toHaveURL(/#agents$/)
  await expect(page.locator('.toy-agents button')).toHaveAttribute('aria-current','page')
  await monitor.assertClean()
})

test('all five labels fit the window after rotating a phone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({width:390,height:844})
  await page.goto('/')
  await expect(page.locator('.charm-face:visible')).toHaveCount(5)
  await page.setViewportSize({width:844,height:390})
  await expect.poll(() => page.locator('.glass-block-item').evaluateAll(items => {
    return items.every(item => {
      const button = item.querySelector('button')!.getBoundingClientRect()
      const label = item.querySelector('.glass-block-label')!
      return button.top > 54 && label.getBoundingClientRect().bottom < innerHeight
        && Number(getComputedStyle(label).opacity) > .9
    })
  })).toBe(true)
})

test('Footnote slides beside the basin and opens its bilingual gallery on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const basin = page.locator('.optical-basin-shell')
  const story = page.locator('.room.active .case-story')
  await openRoomViaToy(page, 'agents')
  await expect.poll(async () => {
    const dock = await basin.boundingBox()
    const content = await story.boundingBox()
    return dock && content && dock.x > content.x + content.width && dock.x < 1280
  }).toBe(true)

  await expect(story.getByRole('heading', { level: 1 })).toHaveText('Footnote')
  await expect(story.getByRole('button', { name: 'Product tour' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(async () => {
    const dock = await basin.boundingBox()
    const room = await page.locator('.room.active').boundingBox()
    return dock && room && dock.y > room.y + room.height && dock.y < 844
  }).toBe(true)
  await page.getByRole('radio', { name: '中' }).click()
  const cover = story.getByRole('button', { name: '产品导览' })
  await cover.click()
  const gallery = page.getByRole('dialog', { name: 'Footnote 产品导览' })
  await expect(gallery.locator('.tour-photo')).toHaveAttribute('data-screen', 'overview')
  await gallery.getByRole('button', { name: '下一张' }).click()
  await expect(gallery.locator('.tour-photo')).toHaveAttribute('data-screen', 'files')
  const zoom = gallery.getByRole('button', { name: '放大截图' })
  await zoom.click()
  await expect(gallery.locator('.tour-canvas')).toHaveAttribute('aria-pressed', 'true')
  await gallery.getByRole('button', { name: '关闭导览' }).click()
  await expect(cover).toBeFocused()
  await page.locator('#logo').click()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')
  await expect.poll(async () => (await basin.boundingBox())?.y).toBeLessThan(60)
})

test('glass stays fixed under pointer movement and toys track a held drag', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 850 })
  await page.goto('/')
  const charm = page.locator('.toy-agents button')
  await expect(charm.locator('.charm-face')).toBeVisible()
  const center = () => charm.evaluate(button => {
    const rect = button.getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  })
  await page.mouse.move(680, 443)
  await expect(page.locator('#stage-nav')).toHaveCSS('transform', 'none')
  const start = await center()
  for (const [x, y] of [[1250,125], [120,730]] as const) {
    await page.mouse.move(x, y, { steps: 10 })
    const point = await center()
    expect(Math.hypot(point.x - start.x, point.y - start.y)).toBeLessThan(5)
    await expect(page.locator('#stage-nav')).toHaveCSS('transform', 'none')
  }
  const rest = await center()
  await page.mouse.move(rest.x, rest.y)
  await page.mouse.down()
  await page.mouse.move(710, 425, { steps: 10 })
  const error = async () => {
    const point = await center()
    return Math.hypot(point.x - 710, point.y - 425)
  }
  await expect.poll(error).toBeLessThan(5)
  // A held drag must stay in place without another pointer event.
  await page.waitForTimeout(650)
  expect(await error()).toBeLessThan(5)
  await page.mouse.up()
  await page.mouse.move(1240, 140)
  await expect.poll(() => page.locator('.toy-agents').evaluate(el => el.dataset.overCenter)).toBe('true')
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room','home')
})
