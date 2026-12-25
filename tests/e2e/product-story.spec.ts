import { expect, test } from '@playwright/test'

test('the cover can pause, and reduced motion leaves a still frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/?lang=en#operations')
  const film = page.locator('.story-film')
  await film.hover()
  await page.getByRole('button', { name: 'Pause animation' }).click()
  await expect(film).toHaveAttribute('data-running', 'false')
  await expect.poll(() => film.evaluate(node =>
    node.getAnimations({ subtree: true }).filter(anim => anim instanceof CSSAnimation)
      .every(anim => anim.playState === 'paused'),
  )).toBe(true)
  await page.getByRole('button', { name: 'Play animation' }).click()
  await expect(film).toHaveAttribute('data-running', 'true')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.getByRole('button', { name: 'Pause animation' })).toBeHidden()
  await expect(film.getByRole('button', { name: 'Product tour' })).toBeVisible()
  await expect.poll(() => film.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0)
})

test('case study chapters and screenshots can follow different orders', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?lang=en#plotline')
  const rail = page.getByRole('navigation', { name: 'Case study sections' })
  const first = rail.getByRole('button', { name: 'Signals' })
  const builder = rail.getByRole('button', { name: 'Builder' })
  await builder.click()
  const diagram = page.getByRole('button', { name: 'Inspect the join in the workflow builder' })
  await expect(diagram).toBeInViewport()
  await diagram.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading')).toHaveText('Which building was it?')
  await page.keyboard.press('Escape')
  await expect(diagram).toBeFocused()
  await first.click()
  await expect(page.getByRole('heading', { name: 'Two spikes in the last week.' })).toBeInViewport()
  await expect(first).toHaveAttribute('aria-current', 'location')
})
