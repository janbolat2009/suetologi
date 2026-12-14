import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET as weekly } from '@/app/api/cron/weekly-summary/route'
import { cronAuthorized, summaryText } from '@/server/weekly-summary'
import { db } from '@/server/db'
import { resetDb } from '../helpers/db'
import { makeOpportunity, makeOrg } from '../helpers/factories'

// Tested on a mocked Telegram only: there is no bot token here, so no real message is ever sent.
type Call = { method: string; body: Record<string, unknown> }
let calls: Call[] = []
function stubTelegram() {
  calls = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ method: String(url).split('/').pop()!, body: JSON.parse(String(init.body)) })
    return Response.json({ ok: true, result: true })
  })
}
const call = (auth?: string) =>
  weekly(new NextRequest('http://localhost/api/cron/weekly-summary', { headers: auth ? { authorization: auth } : {} }))
const future = () => new Date(Date.now() + 3 * 24 * 3600 * 1000)
async function linked(chatId: number, opts: { isDemo?: boolean; lang?: 'kk' | 'ru' } = {}) {
  const orgId = await makeOrg({ isDemo: opts.isDemo ?? false, name: `org-${chatId}` })
  await db()`update orgs set telegram_chat_id = ${chatId}, telegram_lang = ${opts.lang ?? 'ru'} where id = ${orgId}`
  return orgId
}

describe('GET /api/cron/weekly-summary', () => {
  beforeEach(async () => {
    await resetDb()
    stubTelegram()
    process.env.CRON_SECRET = 'test-cron-secret'
    process.env.TELEGRAM_BOT_TOKEN = 'test-token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.CRON_SECRET
    delete process.env.TELEGRAM_BOT_TOKEN
  })

  it('without the secret: 401 and nothing is sent', async () => {
    expect((await call()).status).toBe(401)
    expect((await call('Bearer wrong')).status).toBe(401)
    expect(calls).toHaveLength(0)
  })

  it('sends seats, waiting requests and the nearest date to a linked real organization', async () => {
    const orgId = await linked(111, { lang: 'kk' })
    await makeOpportunity({ orgId, startsAt: future(), capacity: 3, isDemo: false })
    const res = await call('Bearer test-cron-secret')
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ sent: 1, failed: 0 })
    expect(calls).toHaveLength(1)
    expect(String(calls[0]!.body.chat_id)).toBe('111')
    expect(String(calls[0]!.body.text)).toContain('бос орын: 3')
  })

  it('skips an organization without a chat, a test organization and an empty one', async () => {
    const noChat = await makeOrg({ name: 'no-chat' })
    await makeOpportunity({ orgId: noChat, startsAt: future() })
    const demo = await linked(222, { isDemo: true })
    await makeOpportunity({ orgId: demo, startsAt: future(), isDemo: true })
    await linked(333) // linked, but no invitations and no requests
    const res = await call('Bearer test-cron-secret')
    expect(await res.json()).toMatchObject({ sent: 0, skipped: 1 })
    expect(calls).toHaveLength(0)
  })
})

describe('summary pieces', () => {
  it('no empty message', () => {
    expect(summaryText({ lang: 'ru', openSeats: 0, waiting: 0, nearest: null })).toBeNull()
    expect(summaryText({ lang: 'ru', openSeats: 0, waiting: 2, nearest: null })).toContain('ждут Вашего ответа: 2')
  })

  it('secret check is exact', () => {
    expect(cronAuthorized('Bearer s', 's')).toBe(true)
    expect(cronAuthorized('Bearer s', undefined)).toBe(false)
    expect(cronAuthorized(null, 's')).toBe(false)
    expect(cronAuthorized('Bearer s2', 's')).toBe(false)
  })
})
