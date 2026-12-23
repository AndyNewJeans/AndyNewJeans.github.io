import { expect, test, type Page } from '@playwright/test'

const ROOM_IDS = ['about', 'ai-rag', 'order-flow', 'analytics', 'stack'] as const

async function verifyWiredGlassCanvasNonBlank(page: Page) {
  const canvas = page.locator('.wired-glass-canvas')
  await expect(canvas).toBeVisible()

  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.width).toBeGreaterThan(200)
  expect(box!.height).toBeGreaterThan(200)

  // Sample pixels directly inside requestAnimationFrame to prove WebGL2 painted non-blank output
  await expect
    .poll(
      async () =>
        page.evaluate(
          () =>
            new Promise<{ width: number; height: number; nonZeroAlpha: number; distinctBuckets: number }>(
              (resolve) => {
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
                    const r = data[i]
                    const g = data[i + 1]
                    const b = data[i + 2]
                    const a = data[i + 3]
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
              },
            ),
        ),
      { timeout: 10_000 },
    )
    .toMatchObject({
      nonZeroAlpha: expect.any(Number),
      distinctBuckets: expect.any(Number),
    })

  const stats = await page.evaluate(
    () =>
      new Promise<{ width: number; height: number; nonZeroAlpha: number; distinctBuckets: number }>(
        (resolve) => {
          requestAnimationFrame(() => {
            const el = document.querySelector<HTMLCanvasElement>('.wired-glass-canvas')
            if (!el) {
              resolve({ width: 0, height: 0, nonZeroAlpha: 0, distinctBuckets: 0 })
              return
            }
            const off = document.createElement('canvas')
            off.width = 64
            off.height = 64
            const ctx = off.getContext('2d')!
            ctx.drawImage(el, 0, 0, 64, 64)
            const data = ctx.getImageData(0, 0, 64, 64).data
            let nonZeroAlpha = 0
            const buckets = new Set<string>()
            for (let i = 0; i < data.length; i += 16) {
              const r = data[i]
              const g = data[i + 1]
              const b = data[i + 2]
              const a = data[i + 3]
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
        },
      ),
  )

  expect(stats.width).toBeGreaterThan(0)
  expect(stats.height).toBeGreaterThan(0)
  expect(stats.nonZeroAlpha).toBeGreaterThan(0)
  expect(stats.distinctBuckets).toBeGreaterThan(2)
}

async function runPortfolioSmoke(page: Page, viewport: { width: number; height: number }) {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text())
    }
  })
  page.on('pageerror', (err) => {
    pageErrors.push(String(err))
  })

  await page.setViewportSize(viewport)
  await page.goto('/', { waitUntil: 'domcontentloaded' })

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
    const toyButton = page.locator(`.glass-block-item.toy-${roomId} .glass-block-lens`)
    await expect(toyButton).toBeVisible()
    // Toys intentionally drift ±3px on desktop Home, so skip Playwright's zero-movement stability gate
    await toyButton.click({ force: true })

    await expect(page.locator('.studio-app')).toHaveAttribute('data-room', roomId)
    await expect(page).toHaveURL(new RegExp(`#${roomId}$`))
    await expect(page.locator('.room.active.settled')).toBeVisible()
    await expect(page.locator('#room-heading')).toBeVisible()
  }

  // 5. Return Home via brand logo
  await page.locator('#logo').click()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')

  expect(consoleErrors).toEqual([])
  expect(pageErrors).toEqual([])
}

test('desktop 1280x800 smoke: canvas, theme, lang, and all 5 rooms', async ({ page }) => {
  await runPortfolioSmoke(page, { width: 1280, height: 800 })
})

test('mobile 390x844 smoke: canvas, theme, lang, and all 5 rooms', async ({ page }) => {
  await runPortfolioSmoke(page, { width: 390, height: 844 })
})
