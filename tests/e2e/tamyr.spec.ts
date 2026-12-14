import { expect, test } from '@playwright/test'

test('Tamyr: picked categories grow equal branches on both sides; summary and feelings work at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/ru/tamyr')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Тамыр')

  const cats = page.getByTestId('tamyr-categories').getByRole('button')
  await expect(cats.first()).toBeVisible()
  expect(await cats.count()).toBeGreaterThanOrEqual(10)
  await page.getByRole('button', { name: 'Остаётся на руках' }).click()
  await page.getByRole('button', { name: 'Учёба' }).click()
  await expect(page.getByRole('button', { name: 'Учёба' })).toHaveAttribute('aria-pressed', 'true')

  // Each branch has a stay cell and a go cell of the same width.
  const branch = page.locator('[data-branch="study"]')
  const stay = await branch.locator('[data-side="stay"]').boundingBox()
  const go = await branch.locator('[data-side="go"]').boundingBox()
  expect(stay!.width).toBeCloseTo(go!.width, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  await page.getByTestId('tamyr-summary-button').click()
  await expect(page.getByTestId('tamyr-summary')).toContainText('Это не совет')

  // The choice stays on this phone after a reload.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Учёба' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('tamyr-feelings-button').click()
  await expect(page.getByTestId('tamyr-feelings')).toBeVisible()
  const tree = page.getByTestId('tamyr-feelings-tree')
  await page.getByRole('button', { name: 'Очень важно' }).click()
  await expect(page.getByTestId('tamyr-feelings')).toContainText('Если остаться')
  await expect(page.getByTestId('tamyr-feelings')).toContainText('Если уехать')
  // The answer picks the next question, and the root grows from the chosen answer's column.
  await expect(tree.locator('[data-node="closeWho"]')).toBeVisible()
  await expect(tree.locator('[data-root-from="0"]')).toHaveCount(1)
  // Changing an earlier answer regrows the tree from there.
  await page.getByRole('button', { name: 'Не очень' }).click()
  await expect(tree.locator('[data-node="closeWho"]')).toHaveCount(0)
  await expect(tree.locator('[data-node="self"]')).toBeVisible()
  await expect(tree.locator('[data-root-from="2"]')).toHaveCount(1)
  await expect(page.getByTestId('tamyr-stories')).toBeVisible()
})

test('Tamyr in Kazakh fits 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/kk/tamyr')
  for (const name of ['Қолда қалатыны', 'Жұмысты алдын ала сынап көру', '1–3–5 жылдағы мансап']) await page.getByRole('button', { name }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})
