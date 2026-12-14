import { juryLogin } from './helpers'
import { expect, test, type Page } from '@playwright/test'

/** The service worker takes over after the first load; later loads go through it. */
async function waitForWorker(page: Page) {
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready
    return Boolean(reg.active && navigator.serviceWorker.controller)
  })
}

test('a page seen before opens without network; an unseen one shows the offline page', async ({ page, context }) => {
  await juryLogin(page.request)
  await page.request.post('/api/admin/demo/quick', { data: {} })
  await page.goto('/ru')
  await waitForWorker(page)
  await page.goto('/ru/opportunities')
  await expect(page.getByTestId('opp-link').first()).toBeVisible()

  await context.setOffline(true)
  await expect(page.getByTestId('offline-banner')).toBeVisible()

  await page.reload()
  await expect(page.getByTestId('opp-link').first()).toBeVisible()

  // Never opened on this phone: the offline page, in the same language, at the same address.
  await page.goto('/ru/rules')
  await expect(page.getByTestId('offline-page')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Нет интернета' })).toBeVisible()
  await expect(page).toHaveURL(/\/ru\/rules$/)

  // When the network is back, the page loads by itself.
  await context.setOffline(false)
  await expect(page.getByTestId('rules')).toBeVisible()
})

test('a booking made without network is kept on the phone and sent when the network is back', async ({ page, context }) => {
  await juryLogin(page.request)
  // Fresh demo invitations: earlier tests on this server may have taken the seats.
  await page.request.post('/api/admin/demo/reset', { data: {} })
  await page.request.post('/api/admin/demo/quick', { data: {} })
  await page.request.post('/api/sessions', { data: { lang: 'ru', gradeBand: '10', interests: ['it'], baselineContacts: 0 } })
  await page.goto('/ru/opportunities')
  await page.getByTestId('opp-link').first().click()
  await expect(page).toHaveURL(/\/ru\/o\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('button', { name: 'Записаться' })).toBeVisible()
  const title = (await page.getByRole('heading', { level: 1 }).textContent())!.trim()

  await context.setOffline(true)
  await page.getByRole('button', { name: 'Записаться' }).click()
  await expect(page.getByTestId('booking-queued')).toContainText('Запись сохранена на этом телефоне')

  await context.setOffline(false)
  const sent = page.getByText(`Запись на «${title}» отправлена.`)
  await expect(sent).toBeVisible()
  await page.getByRole('link', { name: 'Открыть запись' }).click()
  await expect(page).toHaveURL(/\/ru\/b\/[0-9a-f-]{36}$/)
  await expect(page.getByTestId('booking-status')).toHaveAttribute('data-status', 'requested')
  await expect(page.getByTestId('parent-url')).toBeVisible()
})

test('Lite mode turns off decorations; the poster has a QR code', async ({ page }) => {
  await page.goto('/ru?lite=1')
  await expect(page.locator('html')).toHaveAttribute('data-lite', '')
  await expect(page.locator('svg[data-decor]').first()).toBeHidden()

  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/kk/poster')
  await expect(page.getByTestId('poster').locator('svg path').first()).toBeAttached()
  await expect(page.getByTestId('poster')).toContainText('/kk')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('the offline cache never stores the private booking list on the public catalog', async ({ page }) => {
  expect((await juryLogin(page.request)).status()).toBe(200)
  const quick = await page.request.post('/api/admin/demo/quick', { data: {} })
  expect(quick.status()).toBe(201)
  const { opportunityId } = await quick.json()
  expect((await page.request.post('/api/sessions', { data: { lang: 'ru', gradeBand: '10', interests: ['creative'], baselineContacts: 0 } })).status()).toBe(201)
  const booked = await page.request.post('/api/bookings', { data: { opportunityId, idempotencyKey: crypto.randomUUID() } })
  expect(booked.status()).toBe(201)
  const { bookingId } = await booked.json()
  await page.goto('/ru')
  await waitForWorker(page)
  await page.goto('/ru/opportunities')
  await expect(page.locator(`main a[href="/ru/b/${bookingId}"]`)).toBeVisible()
  await expect.poll(async () => page.evaluate(async () => {
    const keys = await caches.keys()
    for (const key of keys.filter((name) => name.endsWith('-pages'))) {
      const cache = await caches.open(key)
      if (await cache.match('/ru/opportunities', { ignoreSearch: true, ignoreVary: true })) return true
    }
    return false
  })).toBe(false)
  // Give the streamed background cache write time to finish before checking contents.
  await page.waitForTimeout(1000)
  const cachedPrivate = await page.evaluate(async (id) => {
    for (const key of await caches.keys()) {
      const cache = await caches.open(key)
      for (const request of await cache.keys()) {
        if (new URL(request.url).pathname === '/ru/opportunities') {
          const response = await cache.match(request)
          if (response && (await response.text()).includes(id)) return true
        }
      }
    }
    return false
  }, bookingId)
  expect(cachedPrivate).toBe(false)
})

test('sensitive pages receive browser security headers', async ({ request }) => {
  const response = await request.get('/ru/admin')
  expect(response.status()).toBe(200)
  expect(response.headers()['x-frame-options']).toBe('DENY')
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
  expect(response.headers()['referrer-policy']).toBe('no-referrer')
})
