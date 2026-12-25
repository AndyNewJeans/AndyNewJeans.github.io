import { expect, test, type Locator, type Page } from '@playwright/test'

async function settle(dialog: Locator) {
  await expect.poll(() => dialog.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0)
}

async function drag(page: Page, x: number, y: number, dx: number, dy = 0) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 5 })
  await page.mouse.up()
}

// During a native fling the first tap can stop momentum instead of activating
// Close. Wait for the pan's scrollend, ignoring the initial zoom position.
function panEnd(frame: Locator, start: number) {
  return frame.evaluate((el, left) => new Promise<number>(resolve => {
    function finish() {
      if (el.scrollLeft === left) return
      el.removeEventListener('scrollend', finish)
      resolve(el.scrollLeft)
    }
    el.addEventListener('scrollend', finish)
  }), start)
}

test('swipes wrap, keep the controls still and never double as clicks', async ({ page }) => {
  await page.goto('/?lang=en#operations')
  const open = page.getByRole('button', { name: 'Product tour' })
  await open.click()
  const viewer = page.getByRole('dialog')
  const next = viewer.getByRole('button', { name: 'Next screenshot' })
  const zoom = viewer.getByRole('button', { name: 'Zoom screenshot' })
  await settle(viewer)
  const original = await next.boundingBox()
  const frame = (await viewer.getByRole('img').boundingBox())!
  const x = frame.x + frame.width / 2
  const y = frame.y + frame.height / 2

  await drag(page, x, y, 15)
  await expect(viewer).toContainText('1 / 5')
  await expect(zoom).toHaveAttribute('aria-pressed', 'false')
  await settle(viewer)
  await drag(page, x, y, 170)
  await expect(viewer).toContainText('5 / 5')
  await expect(zoom).toHaveAttribute('aria-pressed', 'false')
  await settle(viewer)
  expect(await next.boundingBox()).toEqual(original)
  await drag(page, x, y, -180)
  await expect(viewer).toContainText('1 / 5')
  await expect(zoom).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(viewer).toContainText('3 / 5')
  await settle(viewer)
  await expect(viewer.getByRole('img')).toBeInViewport({ ratio: .99 })
  await page.mouse.click(3, 3)
  await expect(viewer).not.toBeVisible()
  await expect(open).toBeFocused()
  await expect(page).toHaveURL(/#operations$/)
})

test('point zoom preserves the selected detail and panning never turns the page', async ({ page }) => {
  await page.goto('/?lang=en#plotline')
  await page.getByRole('button', { name: 'Product tour' }).click()
  const viewer = page.getByRole('dialog')
  const image = viewer.getByRole('img')
  const zoom = viewer.getByRole('button', { name: 'Zoom screenshot' })
  await settle(viewer)
  const fit = (await image.boundingBox())!
  const x = Math.round(fit.x + fit.width * .42)
  const y = Math.round(fit.y + fit.height * .58)
  await page.mouse.click(x, y)
  await expect(zoom).toHaveAttribute('aria-pressed', 'true')
  await settle(viewer)
  const detail = (await image.boundingBox())!
  expect(detail.width).toBeGreaterThan(fit.width)
  expect(Math.abs(detail.x + detail.width * .42 - x)).toBeLessThan(2)
  expect(Math.abs(detail.y + detail.height * .58 - y)).toBeLessThan(2)
  await drag(page, x, y, -110, 45)
  const panned = (await image.boundingBox())!
  expect(panned.x).toBeCloseTo(detail.x - 110, 0)
  expect(panned.y).toBeCloseTo(detail.y + 45, 0)
  await expect(viewer).toContainText('1 / 5')
  await expect(zoom).toHaveAttribute('aria-pressed', 'true')
  await viewer.getByRole('button', { name: 'Next screenshot' }).click()
  await expect(viewer).toContainText('2 / 5')
  await expect(zoom).toHaveAttribute('aria-pressed', 'false')
  await settle(viewer)
  await expect(image).toBeInViewport({ ratio: .99 })
  await expect(viewer.getByRole('img')).toHaveCount(1)
})

test.describe('touch lightbox', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' })

  test('distinguishes swiping from reading and respects reduced motion', async ({ page }) => {
    await page.goto('/?lang=en#agents')
    await page.getByRole('button', { name: 'Product tour' }).tap()
    const viewer = page.getByRole('dialog')
    const frame = viewer.locator('.tour-canvas')
    // Use real Chromium touch input so the browser owns momentum when zoomed.
    const client = await page.context().newCDPSession(page)
    const box = (await frame.boundingBox())!
    const x = Math.round(box.x + box.width * .7)
    const y = Math.round(box.y + box.height * .5)
    const swipe = async () => {
      for (let i = 0; i <= 8; i++) {
        await client.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: x - 19 * i, y }],
        })
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }

    await swipe()
    await expect(viewer).toContainText('2 / 6')
    await expect(frame).toHaveAttribute('aria-pressed', 'false')
    await frame.tap()
    await expect(frame).toHaveAttribute('aria-pressed', 'true')
    const left = await frame.evaluate(el => el.scrollLeft)
    const [after] = await Promise.all([panEnd(frame, left), swipe()])
    expect(after).toBeGreaterThan(left + 40)
    await expect(viewer).toContainText('2 / 6')
    await expect(frame).toHaveAttribute('aria-pressed', 'true')
    expect(await viewer.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0)
    await viewer.getByRole('button', { name: 'Close tour' }).tap()
    await expect(viewer).not.toBeVisible()
    await expect(page).toHaveURL(/#agents$/)
  })
})
