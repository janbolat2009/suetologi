// Slow 4G + CPU x4, 360x800. Cold cache per screen. Usage: node perf.cjs <runs>
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3200'
const RUNS = Number(process.env.RUNS || 3)
const NET = { offline: false, latency: 150, downloadThroughput: Math.round((1.6 * 1024 * 1024) / 8), uploadThroughput: Math.round((750 * 1024) / 8) }
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
const ip = () => `10.${1 + Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`

async function setup(browser) {
  // Unthrottled: jury sign-in, a quick demo invitation, a test student session. Returns cookies and the invitation id.
  const ctx = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': ip() } })
  const r = ctx.request
  let x = await r.post(BASE + '/api/admin/login', { data: { password: process.env.DEMO_PASSWORD } })
  if (x.status() !== 200) throw new Error('login ' + x.status())
  await r.post(BASE + '/api/admin/demo/reset', { data: {} })
  await r.post(BASE + '/api/admin/demo/quick', { data: {} })
  x = await r.post(BASE + '/api/sessions', { data: { lang: 'ru', gradeBand: '10', interests: ['it'], baselineContacts: 0 } })
  if (x.status() !== 201) throw new Error('session ' + x.status() + await x.text())
  const page = await ctx.newPage()
  await page.goto(BASE + '/ru/opportunities')
  const href = await page.getByTestId('opp-link').first().getAttribute('href')
  const state = await ctx.storageState()
  await ctx.close()
  return { state, href }
}

async function measure(browser, state, label, action) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', storageState: state, extraHTTPHeaders: { 'x-forwarded-for': ip() } })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', NET)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  let bytes = 0, reqs = 0
  const sizes = {}
  const urls = {}
  cdp.on('Network.requestWillBeSent', (e) => { urls[e.requestId] = e.request.url })
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; reqs++; const u = new URL(urls[e.requestId] || 'x:/').pathname; sizes[u] = (sizes[u] || 0) + e.encodedDataLength })
  await page.addInitScript(() => {
    window.__m = { lcp: 0, fcp: 0 }
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__m.fcp = e.startTime }).observe({ type: 'paint', buffered: true })
  })
  const t0 = Date.now()
  const out = await action(page)
  const wall = Date.now() - t0
  const m = await page.evaluate(() => ({ ...window.__m, load: performance.getEntriesByType('navigation')[0]?.loadEventEnd || 0, dcl: performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd || 0 }))
  await ctx.close()
  return { label, bytes, reqs, wall, ...m, out, top: Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 4) }
}

// "Interactive": the main control exists and React has attached to it (a handler is wired), measured from navigation start.
const interactive = (selector) => async (page, url) => {
  await page.goto(url, { waitUntil: 'commit', timeout: 120000 })
  await page.waitForFunction((sel) => { const el = document.querySelector(sel); return !!el && Object.keys(el).some((k) => k.startsWith('__reactProps')) }, selector, { timeout: 60000, polling: 50 })
  return page.evaluate(() => Math.round(performance.now()))
}

;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  const { state, href } = await setup(browser)
  const idMatch = href.match(/[0-9a-f-]{36}/)[0]
  let screens = [
    ['Главная /ru', 'a[href="/ru/start"]', '/ru'],
    ['Анкета /ru/start', 'form button, main button', '/ru/start'],
    ['Приглашения /ru/opportunities', '[data-testid="opp-link"]', '/ru/opportunities'],
    ['Приглашение /ru/o/<id>', 'main button', `/ru/o/${idMatch}`],
  ]
  if (process.env.ONLY) screens = screens.filter((_, i) => String(i) === process.env.ONLY)
  const rows = []
  for (const [label, sel, path] of screens) {
    const runs = []
    for (let i = 0; i < RUNS; i++) runs.push(await measure(browser, path === '/ru/start' || path === '/ru' ? { cookies: [], origins: [] } : state, label, async (p) => interactive(sel)(p, BASE + path)))
    rows.push({ label, kb: med(runs.map((r) => r.bytes)) / 1024, reqs: med(runs.map((r) => r.reqs)), fcp: med(runs.map((r) => r.fcp)), lcp: med(runs.map((r) => r.lcp)), tti: med(runs.map((r) => r.out)), top: runs[0].top })
  }
  // Booking: tap "Записаться" on the invitation page; time until the booking page shows its status.
  const bk = []
  for (let i = 0; i < RUNS; i++) {
    const s2 = await setup(browser)
    const id2 = s2.href.match(/[0-9a-f-]{36}/)[0]
    bk.push(await measure(browser, s2.state, 'Запись', async (p) => {
      await interactive('main button')(p, BASE + `/ru/o/${id2}`)
      const t = Date.now()
      await p.getByRole('button', { name: 'Записаться' }).click()
      await p.getByTestId('booking-status').waitFor({ timeout: 120000 })
      return Date.now() - t
    }))
  }
  rows.push({ label: 'Запись: нажатие → статус записи (вместе с загрузкой приглашения)', kb: med(bk.map((r) => r.bytes)) / 1024, reqs: med(bk.map((r) => r.reqs)), fcp: med(bk.map((r) => r.fcp)), lcp: med(bk.map((r) => r.lcp)), tti: med(bk.map((r) => r.out)), top: bk[0].top })
  for (const r of rows) console.log(JSON.stringify({ ...r, kb: +r.kb.toFixed(0), fcp: Math.round(r.fcp), lcp: Math.round(r.lcp) }))
  await browser.close()
})()
