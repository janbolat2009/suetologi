import { beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { POST as createSession } from '@/app/api/sessions/route'
import { POST as book } from '@/app/api/bookings/route'
import { PATCH as orgPatch } from '@/app/api/org/bookings/[id]/route'
import { POST as feedback } from '@/app/api/feedback/route'
import { GET as metrics } from '@/app/api/metrics/route'
import { orgToken, staffToken } from '@/server/auth'
import { db } from '@/server/db'
import { resetDb } from '../helpers/db'
import { makeOpportunity, makeOrg } from '../helpers/factories'

const B = 'http://localhost/api'
let ip = 0
function req(url: string, init: { method?: string; body?: unknown; cookie?: string } = {}) {
  const headers = new Headers({ 'content-type': 'application/json', 'x-forwarded-for': `203.0.113.${++ip % 250}` })
  if (init.cookie) headers.set('cookie', init.cookie)
  return new NextRequest(url, { method: init.method ?? 'POST', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) })
}
const asOrg = (orgId: string) => `tandau_org=${orgToken(orgId)}`
/** With the jury signed in on the phone, onboarding makes a test session (the only kind that books test invitations). */
async function student(baselineContacts = 0, { jury = false } = {}): Promise<string> {
  const cookie = jury ? `tandau_staff=${staffToken('demo')}` : undefined
  const res = await createSession(req(`${B}/sessions`, { body: { lang: 'ru', gradeBand: '10', interests: ['it'], baselineContacts }, cookie }))
  return res.headers.get('set-cookie')!.match(/tandau_sid=[^;]+/)![0]
}
async function heldMeeting({ isDemo = false } = {}) {
  const org = await makeOrg({ isDemo })
  const opp = await makeOpportunity({ orgId: org, startsAt: new Date(Date.now() + 3 * 864e5), isDemo })
  const cookie = await student(1, { jury: isDemo })
  const { bookingId } = await (await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: randomUUID() }, cookie }))).json()
  const act = (action: string) => orgPatch(req(`${B}/org/bookings/${bookingId}`, { method: 'PATCH', body: { action }, cookie: asOrg(org) }), { params: Promise.resolve({ id: bookingId }) })
  return { org, cookie, bookingId: bookingId as string, act }
}
const studentFeedback = (bookingId: string) => ({ author: 'student', bookingId, rating: 5, learned: 'Как работает склад', liked: '', barrier: 'Далеко ехать' })

describe('POST /api/feedback', () => {
  beforeEach(resetDb)

  it('only after the host marked the meeting held; once per side; nobody else’s booking', async () => {
    const m = await heldMeeting()
    expect((await feedback(req(`${B}/feedback`, { body: studentFeedback(m.bookingId), cookie: m.cookie }))).status).toBe(409)
    await m.act('confirm')
    await db()`update opportunities set starts_at = now() - interval '2 hours'`
    await m.act('complete')
    expect((await feedback(req(`${B}/feedback`, { body: studentFeedback(m.bookingId), cookie: await student() }))).status).toBe(404)
    expect((await feedback(req(`${B}/feedback`, { body: studentFeedback(m.bookingId), cookie: m.cookie }))).status).toBe(201)
    const again = await feedback(req(`${B}/feedback`, { body: studentFeedback(m.bookingId), cookie: m.cookie }))
    expect(again.status).toBe(409)
    expect((await again.json()).error.code).toBe('already_sent')
    const [row] = await db()`select rating, learned, liked, barrier from feedback where author = 'student'`
    expect(row).toEqual({ rating: 5, learned: 'Как работает склад', liked: null, barrier: 'Далеко ехать' })
  })

  it('host feedback: own organization only; rating out of range → 400', async () => {
    const m = await heldMeeting()
    await m.act('confirm')
    await db()`update opportunities set starts_at = now() - interval '2 hours'`
    await m.act('complete')
    const other = await makeOrg({ name: 'Чужая' })
    const body = { author: 'org', bookingId: m.bookingId, wouldInviteAgain: true }
    expect((await feedback(req(`${B}/feedback`, { body, cookie: asOrg(other) }))).status).toBe(404)
    expect((await feedback(req(`${B}/feedback`, { body, cookie: asOrg(m.org) }))).status).toBe(201)
    expect((await feedback(req(`${B}/feedback`, { body: { ...studentFeedback(m.bookingId), rating: 6 }, cookie: m.cookie }))).status).toBe(400)
  })
})

describe('GET /api/metrics', () => {
  beforeEach(resetDb)
  const read = async () => (await metrics(req(`${B}/metrics`, { method: 'GET' }))).json()

  it('a confirmed meeting is not a contact; after "came" it is; test data is counted apart', async () => {
    const m = await heldMeeting()
    await m.act('confirm')
    expect((await read()).real.contactsTotal).toBe(0)
    await db()`update opportunities set starts_at = now() - interval '2 hours'`
    await m.act('complete')
    await feedback(req(`${B}/feedback`, { body: { author: 'org', bookingId: m.bookingId, wouldInviteAgain: true }, cookie: asOrg(m.org) }))

    const d = await heldMeeting({ isDemo: true })
    await d.act('confirm')
    await db()`update opportunities set starts_at = now() - interval '2 hours' where is_demo`
    await d.act('complete')

    const { real, demo } = await read()
    expect(real.contactsTotal).toBe(1)
    expect(real.usersWithContact30d).toBe(1)
    expect(real.reinviteRate).toBe(1)
    expect(demo.contactsTotal).toBe(1)
    expect(demo.reinviteRate).toBeNull()
  })

  it('an empty city: zeros for counts, null for rates', async () => {
    const { real } = await read()
    expect(real).toEqual({ shareWithContact30d: null, baselineShareWithContact: null, students: 0, baselineMedian: null, contactsTotal: 0, usersWithContact30d: 0, contactsPerUser30d: null, reinviteRate: null, openOpportunities: 0 })
  })
})
