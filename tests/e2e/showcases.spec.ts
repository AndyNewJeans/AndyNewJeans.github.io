import { expect, test } from '@playwright/test'

test('Order Flow extracts a sample, confirms it in Chinese and replays on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 660 })
  await page.goto('/#order-flow')
  const sample = page.getByRole('complementary', { name: 'Sample order' })
  await sample.getByRole('button', { name: 'Extract order' }).click()
  await expect(sample).toContainText('Mint× 3')
  await expect(sample).toContainText('Basil× 2')
  await expect(sample).toContainText('Tomorrow')
  await page.getByRole('radio', { name: '中' }).click()
  const translated = page.getByRole('complementary', { name: '订单示例' })
  await translated.getByRole('button', { name: '确认示例' }).click()
  await expect(translated).toContainText('已确认')
  await translated.getByRole('button', { name: '重新演示' }).click()
  await expect(translated).toContainText('新消息')
  await expect(translated).not.toContainText('× 3')
})

test('Analytics switches periods and lets keyboard users inspect each bar', async ({ page }) => {
  await page.goto('/#analytics')
  const chart = page.getByRole('complementary', { name: 'Sample data' })
  const metric = chart.locator('[aria-live]')
  await expect(metric).toContainText('432')
  const friday = chart.getByRole('button', { name: /Friday/ })
  await friday.press('Enter')
  await expect(friday).toHaveAttribute('aria-pressed', 'true')
  await expect(metric).toContainText('65')
  await chart.getByRole('button', { name: 'View 4 weeks' }).click()
  await expect(metric).toContainText('1,311')
  const week = chart.getByRole('button', { name: /Week 4/ })
  await week.click()
  await expect(metric).toContainText('432')
  await week.click()
  await expect(metric).toContainText('1,311')
  await chart.getByRole('button', { name: 'View 7 days' }).click()
  await expect(friday).toHaveAttribute('aria-pressed', 'false')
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
