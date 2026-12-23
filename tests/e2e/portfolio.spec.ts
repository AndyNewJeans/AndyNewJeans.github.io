import { expect, test, type Page } from '@playwright/test'

const ROOM_IDS = ['about', 'ai-rag', 'order-flow', 'analytics', 'stack'] as const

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
  const canvas = page.locator('.wired-glass-canvas')
  await expect(canvas).toBeVisible()

  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.width).toBeGreaterThan(200)
  expect(box!.height).toBeGreaterThan(200)

  const sampleCanvas = () =>
    page.evaluate(
      () =>
        new Promise<{
          width: number
          height: number
          nonZeroAlpha: number
          distinctBuckets: number
        }>((resolve) => {
          requestAnimationFrame(() => {
            const el = document.querySelector<HTMLCanvasElement>('.wired-glass-canvas')
            if (!el || el.width === 0 || el.height === 0) {
              resolve({ width: 0, height: 0, nonZeroAlpha: 0, distinctBuckets: 0 })
              return
            }
            const off = document.createElement('canvas')
            off.width = 64
            off.height = 64
            const ctx = off.getContext('2d')
            if (!ctx) {
              resolve({ width: el.width, height: el.height, nonZeroAlpha: 0, distinctBuckets: 0 })
              return
            }
            ctx.drawImage(el, 0, 0, 64, 64)
            const data = ctx.getImageData(0, 0, 64, 64).data
            let nonZeroAlpha = 0
            const buckets = new Set<string>()
            for (let i = 0; i < data.length; i += 16) {
              const r = data[i] ?? 0
              const g = data[i + 1] ?? 0
              const b = data[i + 2] ?? 0
              const a = data[i + 3] ?? 0
              if (a > 0) nonZeroAlpha++
              buckets.add(`${r >> 4}-${g >> 4}-${b >> 4}`)
            }
            resolve({
              width: el.width,
              height: el.height,
              nonZeroAlpha,
              distinctBuckets: buckets.size,
            })
          })
        }),
    )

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
  // Toys intentionally drift ±3px on desktop Home, so skip Playwright's zero-movement stability gate
  await toyButton.click({ force: true })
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
  expect(cspContent).toContain('https://fonts.googleapis.com')
  expect(cspContent).toContain('https://fonts.gstatic.com')

  // 1. Verify home stage & non-blank WebGL2 wired glass canvas
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')
  await verifyWiredGlassCanvasNonBlank(page)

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
  for (const roomId of ROOM_IDS) {
    await openRoomViaToy(page, roomId)
  }

  // 5. Return Home via brand logo
  await page.locator('#logo').click()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')

  await monitor.assertClean()
}

test('desktop 1280x800 smoke: canvas, CSP, theme, lang, and all 5 rooms', async ({ page }) => {
  await runPortfolioSmoke(page, { width: 1280, height: 800 })
})

test('mobile 390x844 smoke: canvas, CSP, theme, lang, and all 5 rooms', async ({ page }) => {
  await runPortfolioSmoke(page, { width: 390, height: 844 })
})

test('Tech Stack AI keycap highlights both AI & LLM and Testing & CI (delivery) cards', async ({
  page,
}) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await openRoomViaToy(page, 'stack')

  const aiKeycap = page.locator('.room.active .anchor-tile', { hasText: 'AI' })
  await expect(aiKeycap).toHaveAttribute('aria-pressed', 'false')
  await aiKeycap.click()
  await expect(aiKeycap).toHaveAttribute('aria-pressed', 'true')

  const cardStates = await page.locator('.room.active .stack-card').evaluateAll((els) =>
    els.map((el) => ({
      category: (el as HTMLElement).dataset.category,
      highlighted: el.classList.contains('is-highlighted'),
      dimmed: el.classList.contains('is-dimmed'),
    })),
  )

  expect(cardStates.filter((c) => c.highlighted).map((c) => c.category)).toEqual([
    'ai',
    'delivery',
  ])
  expect(cardStates.filter((c) => c.dimmed).map((c) => c.category)).toEqual([
    'frontend',
    'backend',
    'data',
  ])

  // Clicking AI again clears the filter cleanly
  await aiKeycap.click()
  await expect(aiKeycap).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.room.active .stack-card.is-highlighted')).toHaveCount(0)
  await expect(page.locator('.room.active .stack-card.is-dimmed')).toHaveCount(0)

  await monitor.assertClean()
})

test('skip link inside an active room focuses #room-heading without returning Home or mutating hash', async ({
  page,
}) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await openRoomViaToy(page, 'ai-rag')

  // Move focus away to brand logo, then activate skip link
  await page.locator('#logo').focus()
  await page.locator('.skip-link').focus()
  await page.locator('.skip-link').click()

  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'ai-rag')
  expect(await page.evaluate(() => window.location.hash)).toBe('#ai-rag')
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

test('Case Study scrolling advances the continuous SVG progress-thread rail runner cleanly', async ({
  page,
}) => {
  const monitor = await attachErrorMonitor(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await openRoomViaToy(page, 'ai-rag')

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
  expect(initial.activeLabel).toBe('Overview')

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

  // Scroll to bottom and verify rail runner advances to the final stop ("Built")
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
  expect(end.activeLabel).toBe('Built')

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

  await openRoomViaToy(page, 'order-flow')
  const metrics = await page.evaluate(() => {
    const active = document.querySelector('.room.active')
    const card = active?.querySelector<HTMLElement>('.studio-card')
    const wordmark = active?.querySelector<HTMLElement>('.case-wordmark')
    const li = active?.querySelector<HTMLElement>('.case-ol li')
    const rail = active?.querySelector<HTMLElement>('.rail-jump')
    return {
      cardPadTop: card ? parseFloat(getComputedStyle(card).paddingTop) : 0,
      wordmarkFont: wordmark ? parseFloat(getComputedStyle(wordmark).fontSize) : 0,
      liPadLeft: li ? parseFloat(getComputedStyle(li).paddingLeft) : 0,
      railPadLeft: rail ? parseFloat(getComputedStyle(rail).paddingLeft) : 0,
    }
  })

  expect(metrics.cardPadTop).toBeGreaterThanOrEqual(24)
  expect(metrics.wordmarkFont).toBeGreaterThanOrEqual(30)
  expect(metrics.liPadLeft).toBeGreaterThanOrEqual(22)
  expect(metrics.railPadLeft).toBeGreaterThanOrEqual(34)

  await monitor.assertClean()
})
