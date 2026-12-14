import { expect, test } from '@playwright/test'

test('jury demo login: quick demo appears in the lists, the jury cannot wipe test data, real home stays honest', async ({ page }) => {
  await page.goto('/ru/admin')
  await page.getByLabel('Пароль').fill('wrong password')
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByText('Пароль не подошёл.')).toBeVisible()

  await page.getByLabel('Пароль').fill('e2e-demo-pass')
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByText('Демо-вход для жюри.')).toBeVisible()

  await page.getByRole('button', { name: 'Быстрое демо' }).click()
  await expect(page.getByText(/Создано: «Демо: фотостудия»/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Демо: фотостудия' })).toBeVisible()
  await expect(page.getByText('Съёмка с фотографом', { exact: false }).first()).toBeVisible()

  // The password is public: reset is team-only, so one juror cannot wipe another's walkthrough.
  await expect(page.getByRole('button', { name: 'Сбросить тестовые данные' })).toHaveCount(0)
  expect((await page.request.post('/api/admin/demo/reset', { data: {} })).status()).toBe(403)
  await expect(page.getByRole('heading', { name: 'Демо: фотостудия' }).first()).toBeVisible()
})

test('home shows checked numbers, each with a source link', async ({ page }) => {
  await page.goto('/kk')
  await expect(page.getByRole('heading', { name: 'Сандар не дейді' })).toBeVisible()
  await expect(page.getByText('−5,2%')).toBeVisible()
  const sources = page.locator('#facts-title ~ ul a[href^="https://"]')
  await expect(sources).toHaveCount(5)
  const width = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test('the login hint links to a README section that exists and holds the jury password', async ({ page }) => {
  await page.goto('/ru/admin')
  const link = page.getByRole('link', { name: '«Путь жюри» в README' })
  const href = decodeURIComponent((await link.getAttribute('href'))!)
  expect(href).toMatch(/#путь-жюри$/)
  const { readFileSync } = await import('node:fs')
  const readme = readFileSync('README.md', 'utf8')
  const section = readme.split(/^### Путь жюри$/m)[1]!
  expect(section).toContain('/ru/admin')
  expect(section.split(/^#{1,3} /m)[0]).toContain('tandau-jury-2026')
})
