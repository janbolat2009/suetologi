import { beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { POST as createSession } from '@/app/api/sessions/route'
import { POST as book } from '@/app/api/bookings/route'
import { PUT as putQuestions } from '@/app/api/bookings/[id]/questions/route'
import { getStudentQuestions, listOrgQuestions } from '@/server/repos/booking-questions'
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
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
async function student(): Promise<string> {
  const res = await createSession(req(`${B}/sessions`, { body: { lang: 'ru', gradeBand: '10', interests: ['it'], baselineContacts: 0 } }))
  return res.headers.get('set-cookie')!.match(/tandau_sid=[^;]+/)![0]
}
async function booking(cookie: string, orgId?: string): Promise<string> {
  const opp = await makeOpportunity({ orgId: orgId ?? (await makeOrg()), startsAt: new Date(Date.now() + 3 * 24 * 3600 * 1000) })
  const res = await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: randomUUID() }, cookie }))
  return (await res.json()).bookingId
}
const put = (id: string, questionIds: unknown, cookie?: string) =>
  putQuestions(req(`${B}/bookings/${id}/questions`, { method: 'PUT', body: { questionIds }, cookie }), ctx(id))

describe('PUT /api/bookings/[id]/questions', () => {
  beforeEach(resetDb)

  it('saves up to 3 ids that fit the invitation; the organizer sees them', async () => {
    const orgId = await makeOrg()
    const cookie = await student()
    const id = await booking(cookie, orgId)
    const res = await put(id, ['hard', 'day'], cookie)
    expect(res.status).toBe(200)
    const [row] = await db()<{ ids: string[] }[]>`select question_ids as ids from bookings where id = ${id}`
    expect(row!.ids).toEqual(['hard', 'day'])
    expect(await listOrgQuestions(orgId)).toEqual({ [id]: ['hard', 'day'] })
  })

  it('rejects 4 ids, an id of another kind of invitation and free text (400)', async () => {
    const cookie = await student()
    const id = await booking(cookie)
    expect((await put(id, ['hard', 'day', 'start', 'city'], cookie)).status).toBe(400)
    expect((await put(id, ['back'], cookie)).status).toBe(400) // mentor_call question on a job_shadow
    expect((await put(id, ['Сколько платят?'], cookie)).status).toBe(400)
  })

  it("someone else's booking is 404; no session is 401", async () => {
    const id = await booking(await student())
    expect((await put(id, ['day'], await student())).status).toBe(404)
    expect((await put(id, ['day'])).status).toBe(401)
  })

  it('a finished booking cannot be changed (409)', async () => {
    const cookie = await student()
    const id = await booking(cookie)
    await db()`update bookings set status = 'completed' where id = ${id}`
    expect((await put(id, ['day'], cookie)).status).toBe(409)
  })

  it("an organization sees only its own bookings' questions; empty picks are not listed", async () => {
    const mine = await makeOrg()
    const other = await makeOrg({ name: 'Другая' })
    const cookie = await student()
    const a = await booking(cookie, mine)
    const b = await booking(cookie, other)
    await put(b, ['day'], cookie)
    expect(await listOrgQuestions(mine)).toEqual({})
    const q = await getStudentQuestions((await db()<{ s: string }[]>`select session_id as s from bookings where id = ${a}`)[0]!.s, a)
    expect(q?.picked).toEqual([])
    expect(q?.options[0]).toBe('hard')
  })
})
