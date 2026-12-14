import { beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { POST as createSession } from '@/app/api/sessions/route'
import { POST as book } from '@/app/api/bookings/route'
import { GET as ics } from '@/app/api/bookings/[id]/ics/route'
import { db } from '@/server/db'
import { resetDb } from '../helpers/db'
import { makeOpportunity, makeOrg } from '../helpers/factories'

const B = 'http://localhost/api'
let ip = 0
function req(url: string, init: { method?: string; body?: unknown; cookie?: string } = {}) {
  const headers = new Headers({ 'content-type': 'application/json', 'x-forwarded-for': `198.51.100.${++ip % 250}` })
  if (init.cookie) headers.set('cookie', init.cookie)
  return new NextRequest(url, { method: init.method ?? 'POST', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) })
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
async function student(): Promise<string> {
  const res = await createSession(req(`${B}/sessions`, { body: { lang: 'ru', gradeBand: '10', interests: ['it'], baselineContacts: 0 } }))
  return res.headers.get('set-cookie')!.match(/tandau_sid=[^;]+/)![0]
}
async function booking(cookie: string): Promise<string> {
  const opp = await makeOpportunity({ orgId: await makeOrg(), startsAt: new Date(Date.now() + 3 * 24 * 3600 * 1000) })
  const res = await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: randomUUID() }, cookie }))
  return (await res.json()).bookingId
}

describe('GET /api/bookings/[id]/ics', () => {
  beforeEach(resetDb)

  it('gives a calendar file only for the own confirmed booking', async () => {
    const cookie = await student()
    const id = await booking(cookie)
    const before = await ics(req(`${B}/bookings/${id}/ics`, { method: 'GET', cookie }), ctx(id))
    expect(before.status).toBe(404)

    await db()`update bookings set status = 'confirmed' where id = ${id}`
    const res = await ics(req(`${B}/bookings/${id}/ics`, { method: 'GET', cookie }), ctx(id))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/calendar')
    const body = await res.text()
    expect(body).toContain(`UID:booking-${id}@tandau`)
    expect(body).not.toMatch(/tandau_sid|nickname/i)
  })

  it('someone else\'s booking does not exist (404), no session is 401', async () => {
    const id = await booking(await student())
    await db()`update bookings set status = 'confirmed' where id = ${id}`
    const other = await ics(req(`${B}/bookings/${id}/ics`, { method: 'GET', cookie: await student() }), ctx(id))
    expect(other.status).toBe(404)
    const anon = await ics(req(`${B}/bookings/${id}/ics`, { method: 'GET' }), ctx(id))
    expect(anon.status).toBe(401)
  })
})
