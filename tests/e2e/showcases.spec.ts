import { expect, test } from '@playwright/test'

test('operations saves offline, syncs and reconciles the same report in Chinese on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 })
  await page.goto('/#operations')
  const report = page.getByRole('complementary', { name: 'Sample daily report' })
  await expect(report).toContainText('Offline draft')
  await expect(report).toContainText('1,280')
  await report.getByRole('button', { name: 'Save offline' }).click()
  await expect(report).toContainText('Saved on device')
  await report.getByRole('button', { name: 'Reconnect & sync' }).click()
  await expect(report).toContainText('Ledger total')
  await page.getByRole('radio', { name: '中' }).click()
  const translated = page.getByRole('complementary', { name: '日报示例' })
  await translated.getByRole('button', { name: '核对账目' }).click()
  await expect(translated).toContainText('已对账')
  await expect(translated).toContainText('差额0')
  await translated.getByRole('button', { name: '重新演示' }).click()
  await expect(translated).toContainText('离线草稿')
  await expect(translated).not.toContainText('账本合计')
})

test('telemetry compares measurements with the forecast interval by keyboard', async ({ page }) => {
  await page.goto('/#telemetry')
  const chart = page.getByRole('complementary', { name: 'Sample temperature' })
  const metric = chart.locator('[aria-live]')
  await expect(metric).toContainText('25°C')
  await expect(metric).toContainText('22–28°C')
  await chart.getByRole('button', { name: 'Compare readings' }).click()
  await expect(metric).toContainText('34°C')
  await expect(metric).toContainText('Anomaly')
  const nextHour = chart.getByRole('button', { name: /13:00/ })
  await nextHour.press('Enter')
  await expect(nextHour).toHaveAttribute('aria-pressed', 'true')
  await expect(metric).toContainText('23°C')
  await expect(metric).toContainText('Within interval')
  await chart.getByRole('button', { name: 'Show forecast' }).click()
  await expect(metric).toContainText('24°C')
  await expect(nextHour).toHaveAttribute('aria-pressed', 'true')
})

test('bookmarked projects open their updated rooms and preserve the language', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [old, current, title] of [
    ['ai-rag', 'agents', 'AI Agent Workspace'],
    ['order-flow', 'operations', 'Operations & Accounting PWA'],
    ['analytics', 'telemetry', 'Time-Series ML & Telemetry Platform'],
  ] as const) {
    await page.goto('/?lang=en#' + old)
    await expect(page).toHaveURL(new RegExp('lang=en#' + current + '$'))
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  }
})

test('toolkit restores keyboard focus and shows tools in Chinese on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 })
  await page.goto('/#stack')
  await expect(page.getByRole('heading', { name: 'My toolkit' })).toBeFocused()
  const gallery = page.locator('.stack-gallery')
  const frontend = gallery.getByRole('button', { name: 'Frontend' })
  await page.getByRole('link', { name: '@AndyNewJeans' }).press('Tab')
  await expect(frontend).toBeFocused()
  await expect(frontend.getByText('TypeScript')).toBeVisible()
  await frontend.press('Enter')
  const details = page.getByRole('dialog')
  await expect(details).toHaveAccessibleName('Frontend')
  await expect(details.getByText('TypeScript')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(details).not.toBeVisible()
  await expect(frontend).toBeFocused()
  await expect(page).toHaveURL(/#stack$/)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('radio', { name: '中' }).click()
  await gallery.getByRole('button', { name: '后端与自动化' }).click()
  await expect(details.getByText('Python (FastAPI)')).toBeVisible()
  await expect(details.getByRole('button')).toHaveCount(1)
  await details.getByRole('button', { name: '关闭工具详情' }).click()
  await expect(page).toHaveURL(/#stack$/)
  await expect(details).not.toBeVisible()
})

test('toolkit switches adjacent previews with reduced motion on a small laptop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 720 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#stack')
  await expect(page.locator('.room.active.settled')).toBeVisible()
  const gallery = page.locator('.stack-gallery')
  await gallery.getByRole('button', { name: 'Frontend' }).hover()
  await expect(gallery.getByText('TypeScript')).toBeVisible()
  await gallery.getByRole('button', { name: 'Backend' }).hover()
  await expect(gallery.getByText('Python (FastAPI)')).toBeVisible()
  await expect(gallery.getByText('TypeScript')).not.toBeVisible()
  expect(await gallery.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
})

test('toolkit keyboard preview survives mouse leave and cancels pending hover (D2)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#stack')
  await expect(page.getByRole('heading', { name: 'My toolkit' })).toBeFocused()
  const gallery = page.locator('.stack-gallery')
  const frontend = gallery.getByRole('button', { name: 'Frontend' })
  const backend = gallery.getByRole('button', { name: 'Backend' })

  // Start a hover on Backend, then immediately Tab into Frontend so keyboard owns the preview
  await backend.hover()
  await page.getByRole('link', { name: '@AndyNewJeans' }).press('Tab')
  await expect(frontend).toBeFocused()
  await expect(frontend.getByText('TypeScript')).toBeVisible()

  // Leaving Backend with the mouse must NOT dismiss the keyboard-owned Frontend preview
  await page.locator('.stack-frog').hover()
  await page.waitForTimeout(200)
  await expect(frontend).toBeFocused()
  await expect(frontend.getByText('TypeScript')).toBeVisible()
})

test('rapid navigation A -> B -> Home settles cleanly without stale focus or hash drift (A2)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.locator('.glass-block-item.toy-about .glass-block-lens').click({ force: true })
  await page.locator('.glass-block-item.toy-stack .glass-block-lens').click({ force: true })
  await page.locator('#logo').click()

  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')
  await expect(page).toHaveURL(/\/$/)
  await page.waitForTimeout(550)
  await expect(page.locator('.room.settled')).toHaveCount(0)
})

test('responsive toast alignment switches at the 859px / 860px layout boundary (E1)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } })
  })

  // 859px (compact) -> centered toast
  await page.setViewportSize({ width: 859, height: 800 })
  await page.goto('/#about')
  await page.locator('[data-copy-target="github"] .about-copy-btn').click()
  const compactToast = page.locator('[data-glass-toast]').first()
  await expect(compactToast).toBeVisible()
  const compactBox = await compactToast.boundingBox()
  expect(compactBox).not.toBeNull()
  const compactCenterDelta = Math.abs(compactBox!.x + compactBox!.width / 2 - 859 / 2)
  expect(compactCenterDelta).toBeLessThan(24)

  // 860px (wide desktop) -> right-aligned toast (clearly shifted right from centered 859px position)
  await page.setViewportSize({ width: 860, height: 800 })
  await page.locator('[data-copy-target="email"] .about-copy-btn').click()
  const wideToast = page.locator('[data-glass-toast]', {
    hasText: 'andy.chianghotin@gmail.com',
  })
  await expect(wideToast).toBeVisible()
  await expect
    .poll(async () => {
      const box = await wideToast.boundingBox()
      return box ? box.x + box.width : 0
    })
    .toBeGreaterThan(860 - 110)
  const wideBox = await wideToast.boundingBox()
  expect(wideBox).not.toBeNull()
  expect(wideBox!.x).toBeGreaterThan(compactBox!.x + 120)
})
