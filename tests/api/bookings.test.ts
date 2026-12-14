import { beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { POST as createSession } from '@/app/api/sessions/route'
import { POST as book } from '@/app/api/bookings/route'
import { GET as getBooking, PATCH as patchBooking } from '@/app/api/bookings/[id]/route'
import { POST as newParentLink } from '@/app/api/bookings/[id]/parent-link/route'
import { GET as parentView } from '@/app/api/parent/[token]/route'
import { POST as parentAck } from '@/app/api/parent/[token]/ack/route'
import { POST as complain } from '@/app/api/complaints/route'
import { listComplaints } from '@/server/repos/complaints'
import { db } from '@/server/db'
import { resetDb } from '../helpers/db'
import { makeOpportunity, makeOrg } from '../helpers/factories'

const B = 'http://localhost/api'
let ip = 0
function req(url: string, init: { method?: string; body?: unknown; cookie?: string } = {}) {
  const headers = new Headers({ 'content-type': 'application/json', 'x-forwarded-for': `192.0.2.${++ip % 250}` })
  if (init.cookie) headers.set('cookie', init.cookie)
  return new NextRequest(url, { method: init.method ?? 'POST', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) })
}
const ctx = <K extends string>(key: K, value: string) => ({ params: Promise.resolve({ [key]: value } as Record<K, string>) })
async function student(lang = 'ru'): Promise<string> {
  const res = await createSession(req(`${B}/sessions`, { body: { lang, gradeBand: '10', interests: ['it'], baselineContacts: 0 } }))
  return res.headers.get('set-cookie')!.match(/tandau_sid=[^;]+/)![0]
}
const future = () => new Date(Date.now() + 3 * 24 * 3600 * 1000)
const tokenOf = (path: string) => path.split('/p/')[1]!

describe('POST /api/bookings', () => {
  beforeEach(resetDb)

  it('books once per idempotency key: a retry returns the same booking and no second row', async () => {
    const cookie = await student()
    const opp = await makeOpportunity({ orgId: await makeOrg(), startsAt: future() })
    const body = { opportunityId: opp, idempotencyKey: randomUUID(), nickname: 'Әли' }
    const first = await book(req(`${B}/bookings`, { body, cookie }))
    expect(first.status).toBe(201)
    const a = await first.json()
    expect(a.parentPath).toMatch(/^\/ru\/p\/[A-Za-z0-9_-]{40,}$/)
    const again = await (await book(req(`${B}/bookings`, { body, cookie }))).json()
    expect(again.bookingId).toBe(a.bookingId)
    expect(again.parentPath).toBeNull()
    expect((await db()`select count(*)::int as n from bookings`)[0]!.n).toBe(1)
  })

  it('another student cannot see the booking (404), and cannot reuse its key', async () => {
    const mine = await student()
    const theirs = await student()
    const opp = await makeOpportunity({ orgId: await makeOrg(), startsAt: future() })
    const key = randomUUID()
    const { bookingId } = await (await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: key }, cookie: mine }))).json()
    expect((await getBooking(req(`${B}/bookings/${bookingId}`, { method: 'GET', cookie: theirs }), ctx('id', bookingId))).status).toBe(404)
    expect((await getBooking(req(`${B}/bookings/${bookingId}`, { method: 'GET', cookie: mine }), ctx('id', bookingId))).status).toBe(200)
    expect((await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: key }, cookie: theirs }))).status).toBe(409)
  })

  it('past slot → 409 slot_past; full → 409 capacity_full; unchecked host → 404; booked twice → 409 already_booked', async () => {
    const cookie = await student()
    const org = await makeOrg()
    const past = await makeOpportunity({ orgId: org, startsAt: new Date(Date.now() - 3600_000) })
    const one = await makeOpportunity({ orgId: org, startsAt: future(), capacity: 1 })
    const pending = await makeOpportunity({ orgId: await makeOrg({ status: 'pending' }), startsAt: future() })
    const code = async (opportunityId: string, c = cookie) => {
      const res = await book(req(`${B}/bookings`, { body: { opportunityId, idempotencyKey: randomUUID() }, cookie: c }))
      return [res.status, res.status === 201 ? 'ok' : (await res.json()).error.code]
    }
    expect(await code(past)).toEqual([409, 'slot_past'])
    expect(await code(one)).toEqual([201, 'ok'])
    expect(await code(one)).toEqual([409, 'already_booked'])
    expect(await code(one, await student())).toEqual([409, 'capacity_full'])
    expect(await code(pending)).toEqual([404, 'not_found'])
  })

  it('a filled honeypot or a phone number as nickname → 400; no session → 401', async () => {
    const cookie = await student()
    const opp = await makeOpportunity({ orgId: await makeOrg(), startsAt: future() })
    const bad = async (extra: object, c: string | null = cookie) =>
      (await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: randomUUID(), ...extra }, cookie: c ?? undefined }))).status
    expect(await bad({ website: 'http://spam.example' })).toBe(400)
    expect(await bad({ nickname: '+7 701 123 45 67' })).toBe(400)
    expect(await bad({}, null)).toBe(401)
  })

  it('the student can cancel; cancelling twice is refused; a cancelled seat frees up', async () => {
    const cookie = await student()
    const opp = await makeOpportunity({ orgId: await makeOrg(), startsAt: future(), capacity: 1 })
    const { bookingId } = await (await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: randomUUID() }, cookie }))).json()
    const cancel = () => patchBooking(req(`${B}/bookings/${bookingId}`, { method: 'PATCH', body: { action: 'cancel' }, cookie }), ctx('id', bookingId))
    expect((await (await cancel()).json()).status).toBe('cancelled')
    expect((await cancel()).status).toBe(409)
    const other = await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: randomUUID() }, cookie: await student() }))
    expect(other.status).toBe(201)
  })
})

describe('parent card', () => {
  beforeEach(resetDb)

  async function booked() {
    const cookie = await student('kk')
    const opp = await makeOpportunity({ orgId: await makeOrg({ name: 'Аптека' }), startsAt: future() })
    const res = await (await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: randomUUID() }, cookie }))).json()
    return { cookie, ...res, token: tokenOf(res.parentPath) }
  }

  it('shows the visit to the parent without the student session; wrong token 404', async () => {
    const { token, parentPath } = await booked()
    expect(parentPath).toMatch(/^\/kk\/p\//)
    const res = await parentView(req(`${B}/parent/${token}?lang=ru`, { method: 'GET' }), ctx('token', token))
    expect(res.status).toBe(200)
    const { booking } = await res.json()
    expect(booking.hostName).toBe('Аптека')
    expect(booking).not.toHaveProperty('session_id')
    expect((await parentView(req(`${B}/parent/nope`, { method: 'GET' }), ctx('token', 'nope'))).status).toBe(404)
  })

  it('expired link → 410; ack is set once and a repeat does not move it', async () => {
    const { token, bookingId } = await booked()
    expect((await parentAck(req(`${B}/parent/${token}/ack`, { body: {} }), ctx('token', token))).status).toBe(200)
    const [first] = await db()<{ at: Date }[]>`select parent_ack_at as at from bookings where id = ${bookingId}`
    await new Promise((r) => setTimeout(r, 20))
    await parentAck(req(`${B}/parent/${token}/ack`, { body: {} }), ctx('token', token))
    const [second] = await db()<{ at: Date }[]>`select parent_ack_at as at from bookings where id = ${bookingId}`
    expect(second!.at.getTime()).toBe(first!.at.getTime())

    await db()`update bookings set parent_token_expires_at = now() - interval '1 minute' where id = ${bookingId}`
    expect((await parentView(req(`${B}/parent/${token}`, { method: 'GET' }), ctx('token', token))).status).toBe(410)
    expect((await parentAck(req(`${B}/parent/${token}/ack`, { body: {} }), ctx('token', token))).status).toBe(410)
  })

  it('a new parent link replaces the old one', async () => {
    const { token, bookingId, cookie } = await booked()
    const res = await newParentLink(req(`${B}/bookings/${bookingId}/parent-link`, { body: {}, cookie }), ctx('id', bookingId))
    const fresh = tokenOf((await res.json()).parentPath)
    expect((await parentView(req(`${B}/parent/${token}`, { method: 'GET' }), ctx('token', token))).status).toBe(404)
    expect((await parentView(req(`${B}/parent/${fresh}`, { method: 'GET' }), ctx('token', fresh))).status).toBe(200)
  })
})

describe('POST /api/complaints', () => {
  beforeEach(resetDb)

  it('text over 1000 characters → 400; success → 201 and an audit_log row', async () => {
    const opp = await makeOpportunity({ orgId: await makeOrg(), startsAt: future() })
    const long = await complain(req(`${B}/complaints`, { body: { targetType: 'opportunity', targetId: opp, reason: 'unsafe', text: 'a'.repeat(1001) } }))
    expect(long.status).toBe(400)
    const ok = await complain(req(`${B}/complaints`, { body: { targetType: 'opportunity', targetId: opp, reason: 'unsafe', text: 'Позвали одного, без группы' } }))
    expect(ok.status).toBe(201)
    const [row] = await db()<{ action: string }[]>`select action from audit_log where action = 'complaint.create'`
    expect(row?.action).toBe('complaint.create')
    // The answer gives back only the id, not the target's details.
    expect(Object.keys(await ok.json())).toEqual(['id'])
  })

  it('the team sees complaints newest first, with the name of what they are about', async () => {
    const opp = await makeOpportunity({ orgId: await makeOrg(), startsAt: future() })
    await complain(req(`${B}/complaints`, { body: { targetType: 'opportunity', targetId: opp, reason: 'fake' } }))
    await complain(req(`${B}/complaints`, { body: { targetType: 'opportunity', targetId: opp, reason: 'unsafe', text: 'Позвали одного' } }))
    const rows = await listComplaints()
    expect(rows.map((c) => c.reason)).toEqual(['unsafe', 'fake'])
    expect(rows[0]).toMatchObject({ targetType: 'opportunity', targetId: opp, text: 'Позвали одного', isDemo: false })
    expect(rows[0]!.targetTitle).toBeTruthy()
  })
})
