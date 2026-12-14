import { juryLogin } from './helpers'
import { expect, test } from '@playwright/test'
import kk from '../../src/i18n/messages/kk.json' with { type: 'json' }

test('a held meeting becomes a contact: employer marks it, both sides leave feedback, the report counts it as test data', async ({ page, browser }) => {
  const team = await (await browser.newContext()).newPage()
  expect((await juryLogin(team.request)).status()).toBe(200)
  const { orgId } = await (await team.request.post('/api/admin/demo/quick', { data: {} })).json()
  // No fixed date ("by arrangement"): the host can mark it held right after confirming.
  const created = await team.request.post('/api/admin/opportunities', {
    data: { orgId, kind: 'job_shadow', titleRu: 'Демо: встреча по договорённости', durationMinutes: 60, capacity: 2, groupFormat: 'group' },
  })
  const { id: oppId } = await created.json()
  expect((await team.request.patch(`/api/admin/opportunities/${oppId}`, { data: { status: 'published' } })).status()).toBe(200)

  // The jury walks the student path on a phone where it is signed in: a test session, which books test invitations.
  expect((await juryLogin(page.request)).status()).toBe(200)
  await page.request.post('/api/sessions', { data: { lang: 'ru', gradeBand: '9', interests: ['creative'], baselineContacts: 0 } })
  await page.goto(`/ru/o/${oppId}`)
  await page.getByLabel(/Как к тебе обращаться/).fill('Арман')
  await page.getByRole('button', { name: 'Записаться' }).click()
  await expect(page.getByTestId('booking-status')).toHaveAttribute('data-status', 'requested')
  const bookingUrl = page.url()
  // Not confirmed yet: the pass is not punched.
  await expect(page.locator('[data-punched]')).toHaveCount(0)

  const { ruPath } = await (await team.request.post(`/api/admin/orgs/${orgId}/login-link`, { data: {} })).json()
  const employer = await (await browser.newContext()).newPage()
  await employer.goto(ruPath)
  await employer.getByRole('button', { name: 'Войти в кабинет' }).click()
  const card = () => employer.getByTestId('org-booking').filter({ hasText: 'Арман, 9 класс' })
  await card().getByRole('button', { name: 'Подтвердить' }).click()
  await expect(card()).toHaveAttribute('data-status', 'confirmed')
  await card().getByRole('button', { name: 'Состоялось', exact: true }).click()
  await expect(card()).toHaveAttribute('data-status', 'completed')
  await card().getByRole('button', { name: 'Да' }).click()
  await expect(card().getByText('Ваш ответ: пригласили бы снова.')).toBeVisible()

  await page.goto(bookingUrl)
  await expect(page.getByTestId('booking-status')).toHaveAttribute('data-status', 'completed')
  // The visit took place: the pass is punched (the mark is decoration; the status text says the same).
  await expect(page.locator('[data-punched="stamp"]')).toHaveCount(1)
  await page.getByText('5 — очень полезно').click()
  await page.getByLabel('Что нового о профессии').fill('Как выставляют свет')
  await page.getByRole('button', { name: 'Отправить отзыв' }).click()
  await expect(page.getByText('Спасибо! Отзыв сохранён.')).toBeVisible()

  await page.goto('/ru/me')
  await expect(page.getByTestId('my-tries')).toContainText('Демо: встреча по договорённости')
  await expect(page.getByTestId('my-tries')).toContainText('Отзыв оставлен')

  await page.goto('/ru/report')
  const real = page.getByTestId('metrics-real')
  await expect(real.locator('[data-metric="contactsTotal"] [data-value]')).toHaveText('0')
  const demo = page.getByTestId('metrics-demo')
  expect(Number(await demo.locator('[data-metric="contactsTotal"] [data-value]').textContent())).toBeGreaterThanOrEqual(1)
  await expect(demo.locator('[data-metric="reinviteRate"] [data-value]')).toContainText('%')

  // The student removes everything.
  await page.goto('/ru/me')
  page.once('dialog', (d) => d.accept())
  const deleted = page.waitForResponse((r) => r.url().endsWith('/api/sessions/me') && r.request().method() === 'DELETE')
  await page.getByRole('button', { name: 'Удалить все мои данные' }).click()
  expect((await deleted).status()).toBe(204)
  // The tries leave the screen, and the confirmation must still be there after that refresh
  // (it used to vanish with the refresh, so this check passed or failed depending on timing).
  await expect(page.getByTestId('my-tries')).toHaveCount(0)
  await expect(page.getByText('Данные удалены.', { exact: false })).toBeVisible()
  await page.goto(bookingUrl)
  await expect(page.getByTestId('booking-status')).toHaveCount(0)
})

test('two paths have equal weight and fit 360px in Kazakh', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.request.post('/api/sessions', { data: { lang: 'kk', gradeBand: '11', interests: ['it'], baselineContacts: 1 } })
  expect(
    (await page.request.put('/api/conditions', { data: { conditions: [{ id: 'field', importance: 3 }, { id: 'housing', importance: 2 }] } })).status(),
  ).toBe(200)
  await page.goto('/kk/path')
  await expect(page.getByRole('heading', { name: kk.path.title })).toBeVisible()
  await expect(page.getByTestId('path-coverage')).toContainText('2')
  await expect(page.getByTestId('path-cta-stay')).toBeVisible()
  await expect(page.getByTestId('path-cta-go')).toBeVisible()
  const stay = await page.getByTestId('path-cta-stay').boundingBox()
  const go = await page.getByTestId('path-cta-go').boundingBox()
  expect(stay!.width).toBeCloseTo(go!.width, 0)
  expect(stay!.height).toBeCloseTo(go!.height, 0)
  // Stacked on a phone, the two cards are still the same height.
  const stayCard = await page.locator('[data-path="stay"]').boundingBox()
  const goCard = await page.locator('[data-path="go"]').boundingBox()
  expect(stayCard!.height).toBeCloseTo(goCard!.height, 0)
  await expect(page.getByTestId('share-image')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})
