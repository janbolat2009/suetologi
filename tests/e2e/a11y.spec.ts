import { expect, test } from '@playwright/test'

test('touch targets outside paragraphs are at least 44 px on a 360 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  for (const path of ['/ru', '/kk', '/ru/rules', '/ru/privacy', '/ru/opportunities']) {
    await page.goto(path)
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('a[href], button')]
        .filter((el) => getComputedStyle(el).display !== 'inline' || !el.closest('p, li'))
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44))
        .map(({ el, r }) => `${(el.textContent ?? '').trim().slice(0, 24)} ${Math.round(r.width)}x${Math.round(r.height)}`),
    )
    expect(small, path).toEqual([])
  }
})

test('the live region for offline and sent-booking messages is in the page before any message', async ({ page }) => {
  await page.goto('/ru')
  await expect(page.locator('[aria-live="polite"]').first()).toBeAttached()
  await expect(page.getByTestId('offline-banner')).toHaveCount(0)
})
