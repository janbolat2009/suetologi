import { expect, test } from '@playwright/test'
import kk from '../../src/i18n/messages/kk.json' with { type: 'json' }
import { juryLogin } from './helpers'

test.use({ viewport: { width: 360, height: 760 } })

test('the empty catalog takes a structured request in Kazakh without personal fields', async ({ page }) => {
  expect((await juryLogin(page.request)).status()).toBe(200)
  await page.goto('/kk/opportunities')
  const form = page.getByTestId('opportunity-demand')
  await expect(form.getByRole('heading', { name: kk.demand.title })).toBeVisible()
  await form.getByLabel(kk.demand.interest).selectOption('it')
  await form.getByLabel(kk.demand.kind).selectOption('micro_task')
  await form.getByLabel(kk.demand.time).selectOption('after_school')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await form.getByRole('button', { name: kk.demand.submit }).click()
  await expect(form.getByText(kk.demand.testSaved)).toBeVisible()
  expect((await page.request.get('/api/admin/opportunity-demand')).status()).toBe(403)
})
