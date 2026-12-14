// Whole student path in ONE browser profile with the HTTP cache on (what a real phone does): Slow 4G, CPU x4, 360x800.
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3200'
const ip = () => `10.${1 + Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`
const NET = { offline: false, latency: 150, downloadThroughput: Math.round((1.6 * 1024 * 1024) / 8), uploadThroughput: Math.round((750 * 1024) / 8) }
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  const s = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': ip() } })
  await s.request.post(BASE + '/api/admin/login', { data: { password: process.env.DEMO_PASSWORD } })
  await s.request.post(BASE + '/api/admin/demo/reset', { data: {} })
  await s.request.post(BASE + '/api/admin/demo/quick', { data: {} })
  await s.request.post(BASE + '/api/sessions', { data: { lang: 'ru', gradeBand: '10', interests: ['it'], baselineContacts: 0 } })
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', storageState: await s.storageState(), extraHTTPHeaders: { 'x-forwarded-for': ip() } })
  await s.close()
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', NET)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  let bytes = 0, reqs = 0
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; reqs++ })
  const hydrated = (sel) => page.waitForFunction((q) => { const el = document.querySelector(q); return !!el && Object.keys(el).some((k) => k.startsWith('__reactProps')) }, sel, { timeout: 90000, polling: 50 })
  const step = async (label, fn) => {
    bytes = 0; reqs = 0
    const t = Date.now(); await fn(); const ms = Date.now() - t
    console.log(JSON.stringify({ label, kb: Math.round(bytes / 1024), reqs, ms }))
  }
  await step('1 Главная (кэш пуст)', async () => { await page.goto(BASE + '/ru', { waitUntil: 'commit' }); await hydrated('a[href="/ru/start"]') })
  await step('2 /ru/start: тап «Узнать…» (мягкий переход; у профиля уже есть сессия, поэтому вместо формы «продолжить»)', async () => { await page.getByRole('link', { name: 'Узнать, что есть для меня' }).first().click(); await page.waitForURL(/\/ru\/start/); await hydrated('main a') })
  await step('3 Приглашения (документ, кэш тёплый)', async () => { await page.goto(BASE + '/ru/opportunities', { waitUntil: 'commit' }); await hydrated('[data-testid="opp-link"]') })
  await step('4 Приглашение: тап по карточке (мягкий переход)', async () => { await page.getByTestId('opp-link').first().click(); await page.waitForURL(/\/ru\/o\//); await hydrated('main button') })
  await step('5 Запись: тап «Записаться» → статус', async () => { await page.getByRole('button', { name: 'Записаться' }).click(); await page.getByTestId('booking-status').waitFor({ timeout: 90000 }) })
  await browser.close()
})()
