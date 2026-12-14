import { expect, test } from '@playwright/test'

const KAZAKH_GLYPHS = 'Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі'

test('root redirects to a language and both languages render', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/(ru|kk)$/)

  await page.goto('/ru')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Остаться или уехать')
  await page.goto('/kk')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Қалу ма, кету ме')
})

test('language switch keeps the page and remembers the choice', async ({ page, context }) => {
  await page.goto('/ru')
  await page.getByRole('link', { name: 'Қазақша' }).click()
  await expect(page).toHaveURL(/\/kk$/)
  // The choice is saved by the page itself once it has loaded (AppShell); opening "/" in the same instant would race it.
  await expect.poll(async () => (await context.cookies()).find((c) => c.name === 'NEXT_LOCALE')?.value).toBe('kk')
  await page.goto('/')
  await expect(page).toHaveURL(/\/kk$/)
})

test('Kazakh letters render in the display font without fallback', async ({ page }) => {
  await page.goto('/kk')
  await page.evaluate((text) => {
    const el = document.createElement('h2')
    el.className = 'text-display'
    el.id = 'glyphs'
    el.textContent = text
    document.querySelector('main')?.prepend(el)
  }, KAZAKH_GLYPHS)
  await page.evaluate(() => document.fonts.ready)
  const ok = await page.evaluate(() => document.fonts.check('700 32px "Unbounded Variable"', 'ӘәҒғҚқҢңӨөҰұҮүҺһІі'))
  expect(ok).toBe(true)
  await page.screenshot({ path: 'test-results/kk-glyphs.png' })
})

test('no horizontal scroll on a 360px screen in Kazakh', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/kk')
  const width = await page.evaluate(() => document.scrollingElement!.scrollWidth)
  expect(width).toBeLessThanOrEqual(360)
})

test('privacy and rules pages open from the footer in both languages and fit 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  for (const lang of ['kk', 'ru']) {
    await page.goto(`/${lang}`)
    await page.getByRole('contentinfo').getByRole('link').first().click()
    await expect(page.getByTestId('privacy')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    await page.goto(`/${lang}`)
    await page.getByRole('contentinfo').getByRole('link').nth(1).click()
    await expect(page.getByTestId('rules')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  }
})
