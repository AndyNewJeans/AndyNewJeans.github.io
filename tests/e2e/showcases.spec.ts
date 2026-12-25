import { expect, test, type Locator } from '@playwright/test'

async function expectScreenshotToFit(viewer: Locator) {
  await expect.poll(() => viewer.getByRole('img').evaluate(img => {
    if (!(img instanceof HTMLImageElement) || !img.complete || img.naturalWidth < 1000) return false
    const { width, height } = img.getBoundingClientRect()
    return width > 0 && Math.abs(width * img.naturalHeight / img.naturalWidth - height) < 1
  })).toBe(true)
  await expect(viewer.getByRole('button', { name: 'Next screenshot' })).toBeInViewport({ ratio: 1 })
}

test('Footnote links the citation to the original clause and keeps six full screens accessible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?lang=en#agents')
  await expect(page.getByRole('heading', { level: 1, name: 'Footnote' })).toBeFocused()
  await page.getByRole('navigation', { name: 'Case study sections' }).getByText('Sources').click()
  const citation = page.getByRole('button', { name: 'Zoom in on source 1' })
  await citation.press('Enter')
  const viewer = page.getByRole('dialog', { name: 'Footnote product tour' })
  const zoom = viewer.getByRole('button', { name: 'Zoom screenshot' })
  await expect(zoom).toHaveAttribute('aria-pressed', 'true')
  await expect(viewer).toContainText('14 calendar days')
  await expect.poll(() => viewer.locator('.tour-canvas').evaluate(el => el.scrollLeft > 0)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(citation).toBeFocused()

  await page.getByRole('button', { name: 'Check clause 3.3 in the source PDF' }).click()
  await expect(zoom).toHaveAttribute('aria-pressed', 'false')
  for (const id of ['overview', 'files', 'project', 'drafts', 'review', 'runs']) {
    await expect(viewer.locator('.tour-photo')).toHaveAttribute('data-screen', id)
    await expectScreenshotToFit(viewer)
    await page.keyboard.press('ArrowRight')
  }
  await page.keyboard.press('Escape')
  await citation.click()
  await expect(zoom).toHaveAttribute('aria-pressed', 'true')
  // Shrinking an already-open viewer must keep the cited clause in view.
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(() => viewer.getByRole('img').evaluate(img => {
    const rect = img.getBoundingClientRect()
    return Math.abs(rect.x + rect.width * 1153 / 1440 - innerWidth / 2)
  })).toBeLessThan(3)
  await viewer.getByRole('button', { name: 'Next screenshot' }).click()
  await expect(zoom).toHaveAttribute('aria-pressed', 'false')
  await expectScreenshotToFit(viewer)
})

test('Daybook follows the branch report through a desktop export in both languages', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => {
    if (/\/(reconciliation|entry|offline|review|history)[.-].*webp/.test(request.url())) requests.push(request.url())
  })
  await page.goto('/')
  await expect(page.locator('.toy-operations .glass-block-lens')).toBeVisible()
  expect(requests).toEqual([])
  await page.goto('/#operations')
  await expect(page.getByRole('heading', { name: 'Daybook', level: 1 })).toBeFocused()
  const open = page.getByRole('button', { name: 'Product tour' })
  await open.click()
  const viewer = page.getByRole('dialog', { name: 'Daybook product tour' })
  for (const text of ['HK$4,900', 'HK$268', 'HK$4,832', 'paper report', 'ZIP']) {
    await expect(viewer).toContainText(text)
    await expectScreenshotToFit(viewer)
    await page.keyboard.press('ArrowRight')
  }
  await expect(viewer).toContainText('HK$280')
  await page.setViewportSize({ width: 320, height: 568 })
  await expectScreenshotToFit(viewer)
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()

  await page.setViewportSize({ width: 320, height: 660 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('radio', { name: '中' }).click()
  const rail = page.getByRole('navigation', { name: '章节导航' })
  await rail.getByRole('button', { name: '审核' }).click()
  const review = page.getByRole('button', { name: '放大查看审核' })
  await expect(review).toBeInViewport()
  await review.click()
  const translated = page.getByRole('dialog', { name: 'Daybook 产品导览' })
  await expect(translated).toContainText('4,620 港元')
  await translated.getByRole('button', { name: '放大截图' }).click()
  expect(await translated.locator('.tour-canvas').evaluate(el => el.scrollLeft > 0)).toBe(true)
  await translated.getByRole('button', { name: '下一张' }).click()
  await expect(translated).toContainText('两家分店')
  await translated.getByRole('button', { name: '关闭导览' }).click()
  await expect(review).toBeFocused()
  await expect(page).toHaveURL(/#operations$/)
})

test('Plotline opens the five real screens, zooms and returns focus without leaving the project', async ({ page }) => {
  await page.goto('/#plotline')
  await expect(page.getByRole('heading', { name: 'Plotline', level: 1 })).toBeFocused()

  const open = page.getByRole('button', { name: 'Product tour' })
  await page.keyboard.press('Tab')
  await expect(open).toBeFocused()
  await page.keyboard.press('Enter')
  const viewer = page.getByRole('dialog', { name: 'Plotline product tour' })
  await expect(viewer).toContainText('80% prediction interval')
  await expect(viewer).toContainText('synthetic')
  const zoom = viewer.getByRole('button', { name: 'Zoom screenshot' })
  await zoom.click()
  await expect(zoom).toHaveAttribute('aria-pressed', 'true')

  for (const title of [
    'Two spikes in the last week',
    'Which building was it?',
    'Will the spike happen again?',
    'The north unit stayed hot',
    'Tomorrow’s power demand',
  ]) {
    await page.keyboard.press('ArrowRight')
    await expect(viewer.getByRole('heading')).toHaveText(title)
    await expect(zoom).toHaveAttribute('aria-pressed', 'false')
    await expectScreenshotToFit(viewer)
  }
  await page.keyboard.press('ArrowLeft')
  await expect(viewer).toContainText('The north unit stayed hot')
  await page.keyboard.press('Escape')
  await expect(viewer).not.toBeVisible()
  await expect(open).toBeFocused()
  await expect(page).toHaveURL(/#plotline$/)
})

test('Plotline chapters open the matching screenshot in Chinese on a small screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 658 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?lang=zh#plotline')
  const rail = page.getByRole('navigation', { name: '章节导航' })
  const models = rail.getByRole('button', { name: '模型' })
  await models.click()
  await expect(models).toHaveAttribute('aria-current', 'location')
  const trigger = page.getByRole('button', { name: '放大查看模型' })
  await expect(trigger).toBeInViewport()
  await trigger.click()
  const viewer = page.getByRole('dialog', { name: 'Plotline 产品导览' })
  await expect(viewer).toContainText('季节性朴素模型')
  await viewer.getByRole('button', { name: '下一张' }).click()
  await expect(viewer).toContainText('北区机组持续过热')
  await viewer.getByRole('button', { name: '放大截图' }).click()
  const frame = viewer.locator('.tour-canvas')
  // The flags are near the right edge. The toolbar zoom should reveal them immediately.
  expect(await frame.evaluate(el => el.scrollLeft > 0 && el.scrollWidth > el.clientWidth)).toBe(true)
  await viewer.getByRole('button', { name: '关闭导览' }).click()
  await expect(trigger).toBeFocused()
  await expect(page).toHaveURL(/lang=zh#plotline$/)
})

test('Plotline keeps the cover and chapter links clear of chrome in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const screenshots: string[] = []
  page.on('request', request => {
    if (/\/(forecast|builder|explore|comparison|anomalies)[.-]/.test(request.url())) {
      screenshots.push(request.url())
    }
  })
  await page.goto('/')
  const toy = page.locator('.toy-plotline .glass-block-lens')
  await expect(toy).toBeVisible()
  expect(screenshots).toEqual([])
  await toy.click({ force: true })
  await expect(page).toHaveURL(/#plotline$/)
  const rail = page.getByRole('navigation', { name: 'Case study sections' })
  await expect(rail).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.plot-cover')).toBeInViewport({ ratio: 1 })
  await expect.poll(() => screenshots.some(url => url.includes('/forecast'))).toBe(true)
  const top = await rail.boundingBox()
  const header = await page.locator('.chrome-bar').boundingBox()
  expect(top!.y).toBeGreaterThanOrEqual(header!.y + header!.height)
  await page.getByRole('button', { name: 'Product tour' }).click()
  await expectScreenshotToFit(page.getByRole('dialog'))
  await page.goBack()
  await expect(page.locator('.studio-app')).toHaveAttribute('data-room', 'home')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('bookmarked projects open their updated rooms and preserve the language', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [old, current, title] of [
    ['ai-rag', 'agents', 'Footnote'],
    ['order-flow', 'operations', 'Daybook'],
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
  await page.locator('.stack-charm').hover()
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
