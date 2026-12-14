import { expect, test } from '@playwright/test'

test('moving to another section runs a view transition and keeps the header in place', async ({ page }) => {
  await page.goto('/ru')
  await page.evaluate(() => {
    const w = window as unknown as { __vt: number }
    w.__vt = 0
    const start = document.startViewTransition?.bind(document)
    if (start) document.startViewTransition = ((arg: Parameters<typeof start>[0]) => ((w.__vt += 1), start(arg))) as typeof document.startViewTransition
  })
  const headerBefore = await page.locator('body > header').boundingBox()
  await page.locator('footer').getByRole('link', { name: 'Калькулятор' }).click()
  await expect(page).toHaveURL(/\/ru\/calc$/)
  await expect(page.getByTestId('calc-result')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __vt: number }).__vt)).toBeGreaterThanOrEqual(1)
  expect(await page.locator('body > header').boundingBox()).toEqual(headerBefore)
})
