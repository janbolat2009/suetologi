import { juryLogin } from './helpers'
import { expect, test, type Page } from '@playwright/test'

/** Records every Content-Security-Policy violation the page reports, from the very first script on. */
async function watchCsp(page: Page): Promise<{ flush: () => Promise<void>; seen: string[] }> {
  const seen: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) seen.push(m.text())
  })
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] }
    w.__csp = []
    document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`))
  })
  // The list lives in the page: read it before every navigation.
  const flush = async () => void seen.push(...(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)))
  return { flush, seen }
}

test('pages and API answer with security headers', async ({ page }) => {
  for (const path of ['/ru', '/api/opportunities', '/sw.js']) {
    const res = await page.request.get(path)
    const h = res.headers()
    expect(h['content-security-policy'], path).toContain("frame-ancestors 'none'")
    expect(h['content-security-policy'], path).toContain('img-src')
    expect(h['content-security-policy'], path).not.toContain('unsafe-eval')
    expect(h['strict-transport-security'], path).toContain('max-age=63072000')
    expect(h['x-content-type-options'], path).toBe('nosniff')
    expect(h['referrer-policy'], path).toBe('strict-origin-when-cross-origin')
    expect(h['permissions-policy'], path).toContain('geolocation=()')
    expect(h['permissions-policy'], path).toContain('camera=()')
  }
  // Personal pages and token links send no Referer at all, even within the site.
  for (const path of ['/ru/admin', '/kk/p/not-a-real-token', '/ru/org/login/not-a-real-token', '/ru/me', '/kk/b/00000000-0000-4000-8000-000000000000']) {
    expect((await page.request.get(path)).headers()['referrer-policy'], path).toBe('no-referrer')
  }
  expect((await page.request.get('/ru/opportunities')).headers()['referrer-policy']).toBe('strict-origin-when-cross-origin')
  // A page address that does not exist: 404 in the page's language, not Next's English page.
  for (const [path, title] of [['/kk/no-such-page', 'Мұндай бет жоқ'], ['/ru/no/such/page', 'Такой страницы нет']] as const) {
    const res = await page.goto(path)
    expect(res?.status(), path).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    await expect(page.locator('html')).toHaveAttribute('lang', path.slice(1, 3))
  }
  // An address without a route answers in the same JSON error format.
  const nope = await page.request.get('/api/nope')
  expect(nope.status()).toBe(404)
  expect(await nope.json()).toEqual({ error: { code: 'not_found', messageKey: 'errors.not_found' } })
  // The Telegram webhook still answers in JSON (it is rejected here only because the secret is missing).
  const hook = await page.request.post('/api/telegram/webhook', { data: { update_id: 1 } })
  expect(hook.status()).toBe(401)
  expect(await hook.json()).toEqual({ error: { code: 'unauthorized', messageKey: 'errors.unauthorized' } })
})

test('the policy blocks nothing the app uses: onboarding, map tiles, QR poster, service worker', async ({ page }) => {
  const csp = await watchCsp(page)
  expect((await juryLogin(page.request)).status()).toBe(200)
  const { orgId } = await (await page.request.post('/api/admin/demo/quick', { data: {} })).json()
  expect((await page.request.patch(`/api/admin/orgs/${orgId}`, { data: { lat: 50.0547, lng: 72.9647 } })).status()).toBe(200)

  await page.goto('/ru')
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.ready).active))

  await csp.flush()
  await page.goto('/kk/start')
  await expect(page.getByRole('button').first()).toBeVisible()

  await csp.flush()
  await page.goto('/ru/opportunities/map')
  const map = page.getByTestId('org-map')
  await expect(map.locator('path.leaflet-interactive').first()).toBeAttached()
  // Tiles are requested from OpenStreetMap (the request itself may fail offline; the policy must allow it).
  await expect(map.locator('img.leaflet-tile').first()).toHaveAttribute('src', /^https:\/\/tile\.openstreetmap\.org\//)

  await csp.flush()
  await page.goto('/ru/poster')
  await expect(page.getByTestId('poster').locator('svg path').first()).toBeAttached()

  // The rest of the public pages and the admin (the jury is signed in on this phone).
  await page.request.post('/api/sessions', { data: { lang: 'ru', gradeBand: '10', interests: ['it'], baselineContacts: 0 } })
  for (const path of ['/ru/calc', '/ru/ladder', '/kk/lesson?grade=11', '/ru/opportunities', '/ru/conditions', '/ru/result', '/ru/path', '/ru/me', '/ru/report', '/ru/survey', '/ru/rules', '/ru/privacy', '/ru/offline', '/ru/admin', '/ru/admin/research']) {
    await csp.flush()
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }).first(), path).toBeVisible()
  }
  await csp.flush()

  expect(csp.seen).toEqual([])
})
