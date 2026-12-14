import { beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { POST as createSession } from '@/app/api/sessions/route'
import { POST as book } from '@/app/api/bookings/route'
import { GET as getBooking, PATCH as studentPatch } from '@/app/api/bookings/[id]/route'
import { POST as loginLink } from '@/app/api/admin/orgs/[id]/login-link/route'
import { GET as listOrgs } from '@/app/api/admin/orgs/route'
import { POST as orgLogin } from '@/app/api/org/login/route'
import { PATCH as orgPatchBooking } from '@/app/api/org/bookings/[id]/route'
import { POST as orgCreateOpp } from '@/app/api/org/opportunities/route'
import { GET as template, PATCH as orgPatchOpp } from '@/app/api/org/opportunities/[id]/route'
import { GET as openList } from '@/app/api/opportunities/route'
import { PATCH as adminPatchOpp } from '@/app/api/admin/opportunities/[id]/route'
import { orgToken, staffToken } from '@/server/auth'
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
const admin = () => `tandau_staff=${staffToken('admin')}`
const demo = () => `tandau_staff=${staffToken('demo')}`
const asOrg = (orgId: string) => `tandau_org=${orgToken(orgId)}`
const inDays = (d: number) => new Date(Date.now() + d * 24 * 3600 * 1000)

async function student(): Promise<string> {
  const res = await createSession(req(`${B}/sessions`, { body: { lang: 'ru', gradeBand: '9', interests: ['it'], baselineContacts: 0 } }))
  return res.headers.get('set-cookie')!.match(/tandau_sid=[^;]+/)![0]
}
async function booked(orgId: string, startsAt = inDays(3)) {
  const cookie = await student()
  const opp = await makeOpportunity({ orgId, startsAt })
  const res = await book(req(`${B}/bookings`, { body: { opportunityId: opp, idempotencyKey: randomUUID(), nickname: 'Дана' }, cookie }))
  const { bookingId } = await res.json()
  return { cookie, opp, bookingId: bookingId as string }
}
const orgAction = (orgId: string, bookingId: string, body: unknown) =>
  orgPatchBooking(req(`${B}/org/bookings/${bookingId}`, { method: 'PATCH', body, cookie: asOrg(orgId) }), ctx(bookingId))

const goodOpp = {
  kind: 'job_shadow',
  titleRu: 'День в аптеке',
  tags: ['medicine'],
  startsAt: inDays(5).toISOString(),
  durationMinutes: 120,
  capacity: 3,
  locationText: 'пр. Металлургов, 1',
  groupFormat: 'group',
  minAge: 14,
  safetyAgreed: true,
}

describe('sign-in link for the employer cabinet', () => {
  beforeEach(resetDb)

  it('admin makes a 7-day link; the link signs in once pressed; a new link cancels the old one', async () => {
    const org = await makeOrg()
    const first = await loginLink(req(`${B}/admin/orgs/${org}/login-link`, { body: {}, cookie: admin() }), ctx(org))
    expect(first.status).toBe(201)
    const { ruPath, kkPath } = await first.json()
    expect(ruPath).toMatch(/^\/ru\/org\/login\/[A-Za-z0-9_-]{40,}$/)
    expect(kkPath).toBe(ruPath.replace('/ru/', '/kk/'))
    const token = ruPath.split('/login/')[1]
    const [{ days }] = await db()`select round(extract(epoch from expires_at - now()) / 86400)::int as days from org_access_tokens`
    expect(days).toBe(7)

    const signedIn = await orgLogin(req(`${B}/org/login`, { body: { token } }))
    expect(signedIn.status).toBe(200)
    expect(signedIn.headers.get('set-cookie')).toMatch(/tandau_org=[^;]+;.*HttpOnly/i)

    await loginLink(req(`${B}/admin/orgs/${org}/login-link`, { body: {}, cookie: admin() }), ctx(org))
    expect((await orgLogin(req(`${B}/org/login`, { body: { token } }))).status).toBe(404)
  })

  it('an expired link → 410 link_expired; an unknown link → 404; an unverified organization gets no link', async () => {
    const org = await makeOrg()
    const { ruPath } = await (await loginLink(req(`${B}/admin/orgs/${org}/login-link`, { body: {}, cookie: admin() }), ctx(org))).json()
    await db()`update org_access_tokens set expires_at = now() - interval '1 minute'`
    const expired = await orgLogin(req(`${B}/org/login`, { body: { token: ruPath.split('/login/')[1] } }))
    expect(expired.status).toBe(410)
    expect((await expired.json()).error.code).toBe('link_expired')
    expect((await orgLogin(req(`${B}/org/login`, { body: { token: 'x'.repeat(43) } }))).status).toBe(404)

    const pending = await makeOrg({ status: 'pending' })
    expect((await loginLink(req(`${B}/admin/orgs/${pending}/login-link`, { body: {}, cookie: admin() }), ctx(pending))).status).toBe(409)
  })

  it('the demo role makes links only for test organizations', async () => {
    const real = await makeOrg()
    const test = await makeOrg({ isDemo: true })
    expect((await loginLink(req(`${B}/admin/orgs/${real}/login-link`, { body: {}, cookie: demo() }), ctx(real))).status).toBe(403)
    expect((await loginLink(req(`${B}/admin/orgs/${test}/login-link`, { body: {}, cookie: demo() }), ctx(test))).status).toBe(201)
  })

  it('an employer cookie opens nothing in the admin area', async () => {
    const org = await makeOrg()
    expect((await listOrgs(req(`${B}/admin/orgs`, { method: 'GET', cookie: asOrg(org) }))).status).toBe(401)
    expect((await loginLink(req(`${B}/admin/orgs/${org}/login-link`, { body: {}, cookie: asOrg(org) }), ctx(org))).status).toBe(401)
  })
})

describe('PATCH /api/org/bookings/[id]', () => {
  beforeEach(resetDb)

  it("employer A cannot touch employer B's booking: 404", async () => {
    const a = await makeOrg({ name: 'Организация А' })
    const b = await makeOrg({ name: 'Организация Б' })
    const { bookingId } = await booked(b)
    expect((await orgAction(a, bookingId, { action: 'confirm' })).status).toBe(404)
    expect((await orgAction(b, bookingId, { action: 'confirm' })).status).toBe(200)
  })

  it('"came" on a booking that is only requested → 409; before the meeting starts → 409 not_started', async () => {
    const org = await makeOrg()
    const { bookingId } = await booked(org)
    expect((await orgAction(org, bookingId, { action: 'complete' })).status).toBe(409)
    await orgAction(org, bookingId, { action: 'confirm' })
    const early = await orgAction(org, bookingId, { action: 'complete' })
    expect(early.status).toBe(409)
    expect((await early.json()).error.code).toBe('not_started')
    await db()`update opportunities set starts_at = now() - interval '1 hour'`
    expect(await (await orgAction(org, bookingId, { action: 'complete' })).json()).toEqual({ status: 'completed' })
    const [row] = await db()`select org_completed_at is not null as done from bookings`
    expect(row!.done).toBe(true)
  })

  it('confirm shows the organization contact to the student, and only then', async () => {
    const org = await makeOrg()
    await db()`update orgs set contact_value = '+7 700 000 00 00' where id = ${org}`
    const { cookie, bookingId } = await booked(org)
    const before = await (await getBooking(req(`${B}/bookings/${bookingId}`, { method: 'GET', cookie }), ctx(bookingId))).json()
    expect(before.booking.contact).toBeNull()
    await orgAction(org, bookingId, { action: 'confirm' })
    const after = await (await getBooking(req(`${B}/bookings/${bookingId}`, { method: 'GET', cookie }), ctx(bookingId))).json()
    expect(after.booking.status).toBe('confirmed')
    expect(after.booking.contact).toBe('+7 700 000 00 00')
  })

  it('another time: a past time → 400; a future one waits for the student, who accepts it', async () => {
    const org = await makeOrg()
    const { cookie, bookingId } = await booked(org)
    expect((await orgAction(org, bookingId, { action: 'propose_time', proposedAt: inDays(-1).toISOString() })).status).toBe(400)
    const at = inDays(4).toISOString()
    expect(await (await orgAction(org, bookingId, { action: 'propose_time', proposedAt: at })).json()).toEqual({ status: 'time_proposed' })
    const accepted = await studentPatch(req(`${B}/bookings/${bookingId}`, { method: 'PATCH', body: { action: 'accept_time' }, cookie }), ctx(bookingId))
    expect(await accepted.json()).toEqual({ status: 'confirmed' })
    const [row] = await db()`select proposed_at from bookings`
    expect(new Date(row!.proposed_at).toISOString()).toBe(at)
  })

  it('a blocked organization loses access at once, even with a valid cookie', async () => {
    const org = await makeOrg()
    const { bookingId } = await booked(org)
    await db()`update orgs set verified_status = 'blocked'`
    expect((await orgAction(org, bookingId, { action: 'confirm' })).status).toBe(403)
  })

  it('without an employer cookie → 401', async () => {
    const org = await makeOrg()
    const { bookingId } = await booked(org)
    const res = await orgPatchBooking(req(`${B}/org/bookings/${bookingId}`, { method: 'PATCH', body: { action: 'confirm' } }), ctx(bookingId))
    expect(res.status).toBe(401)
  })
})

describe('POST /api/org/opportunities', () => {
  beforeEach(resetDb)
  const create = (orgId: string, body: unknown) => orgCreateOpp(req(`${B}/org/opportunities`, { body, cookie: asOrg(orgId) }))

  it('age under 14 → 400; rules not ticked → 400; in-person without an address → 400', async () => {
    const org = await makeOrg()
    expect((await create(org, { ...goodOpp, minAge: 13 })).status).toBe(400)
    expect((await create(org, { ...goodOpp, safetyAgreed: false })).status).toBe(400)
    expect((await create(org, { ...goodOpp, locationText: '' })).status).toBe(400)
    expect((await create(org, { ...goodOpp, groupFormat: 'online', locationText: '' })).status).toBe(201)
  })

  it('a new invitation is published at once and shows in the open list; closing hides it', async () => {
    const org = await makeOrg()
    const res = await create(org, goodOpp)
    expect(res.status).toBe(201)
    const { id } = await res.json()
    const list = async () => (await (await openList(req(`${B}/opportunities`, { method: 'GET' }))).json()).opportunities.map((o: { id: string }) => o.id)
    expect(await list()).toContain(id)
    const closed = await orgPatchOpp(req(`${B}/org/opportunities/${id}`, { method: 'PATCH', body: { status: 'closed' }, cookie: asOrg(org) }), ctx(id))
    expect(closed.status).toBe(200)
    expect(await list()).not.toContain(id)
  })

  it('the organization re-opens what it closed itself, but not what the moderator closed', async () => {
    const org = await makeOrg()
    const patch = (id: string, status: 'published' | 'closed') =>
      orgPatchOpp(req(`${B}/org/opportunities/${id}`, { method: 'PATCH', body: { status }, cookie: asOrg(org) }), ctx(id))
    const own = (await (await create(org, goodOpp)).json()).id
    expect((await patch(own, 'closed')).status).toBe(200)
    expect((await patch(own, 'published')).status).toBe(200)

    const flagged = (await (await create(org, goodOpp)).json()).id
    // The moderator closes it after a complaint.
    expect((await adminPatchOpp(req(`${B}/admin/opportunities/${flagged}`, { method: 'PATCH', body: { status: 'closed' }, cookie: admin() }), ctx(flagged))).status).toBe(200)
    const reopen = await patch(flagged, 'published')
    expect(reopen.status).toBe(409)
    expect(await reopen.json()).toEqual({ error: { code: 'closed_by_moderator', messageKey: 'errors.closed_by_moderator' } })
    const [row] = await db()<{ status: string }[]>`select status::text as status from opportunities where id = ${flagged}`
    expect(row!.status).toBe('closed')
  })

  it('only kinds agreed on the call; another organization cannot close it (404)', async () => {
    const org = await makeOrg()
    await db()`update orgs set safe_formats = '{excursion}' where id = ${org}`
    const refused = await create(org, goodOpp)
    expect(refused.status).toBe(400)
    expect((await refused.json()).error.code).toBe('kind_not_agreed')
    const { id } = await (await create(org, { ...goodOpp, kind: 'excursion' })).json()
    const other = await makeOrg({ name: 'Другая' })
    const res = await orgPatchOpp(req(`${B}/org/opportunities/${id}`, { method: 'PATCH', body: { status: 'closed' }, cookie: asOrg(other) }), ctx(id))
    expect(res.status).toBe(404)
  })

  it('a test organization makes test invitations', async () => {
    const org = await makeOrg({ isDemo: true })
    const { id } = await (await create(org, goodOpp)).json()
    const [row] = await db()`select is_demo from opportunities where id = ${id}`
    expect(row!.is_demo).toBe(true)
  })
})


describe('repeat an opportunity', () => {
  beforeEach(resetDb)

  it('copies only a past invitation of the signed-in host and leaves scheduling out of the template', async () => {
    const host = await makeOrg()
    const old = await makeOpportunity({ orgId: host, startsAt: inDays(-2), tags: ['it'], titleKk: 'Тест атауы' })
    const future = await makeOpportunity({ orgId: host, startsAt: inDays(2) })
    const other = await makeOrg()
    const load = (id: string, orgId: string) => template(req(`${B}/org/opportunities/${id}`, { method: 'GET', cookie: asOrg(orgId) }), ctx(id))
    expect((await load(old, other)).status).toBe(404)
    expect((await load(future, host)).status).toBe(404)
    const copy = await load(old, host)
    expect(copy.status).toBe(200)
    const body = (await copy.json()).template
    expect(body).toMatchObject({ titleKk: 'Тест атауы', tags: ['it'] })
    expect(body).not.toHaveProperty('startsAt')
    expect(body).not.toHaveProperty('capacity')
    const proposal = { ...goodOpp, ...body, publicationId: randomUUID() }
    const publish = () => orgCreateOpp(req(`${B}/org/opportunities`, { body: proposal, cookie: asOrg(host) }))
    const first = await publish()
    expect(first.status).toBe(201)
    const { id } = await first.json()
    expect(id).not.toBe(old)
    expect((await (await publish()).json()).id).toBe(id)
    expect(await db()`select id from opportunities where org_id = ${host}`).toHaveLength(3)
  })
})

describe('student requests another time', () => {
  beforeEach(resetDb)

  it('accepts only a preset period and requires the host to send a future proposal', async () => {
    const org = await makeOrg()
    const cookie = await student()
    const opportunityId = await makeOpportunity({ orgId: org, startsAt: inDays(1) })
    const idempotencyKey = randomUUID()
    const submit = (timePreference: string) => book(req(`${B}/bookings`, { body: { opportunityId, idempotencyKey, timePreference }, cookie }))
    expect((await submit('personal availability')).status).toBe(400)
    const first = await submit('after_school')
    expect(first.status).toBe(201)
    const { bookingId } = await first.json()
    expect(await (await submit('weekend')).json()).toMatchObject({ bookingId, parentPath: null })
    const booking = async () => (await (await getBooking(req(`${B}/bookings/${bookingId}`, { method: 'GET', cookie }), ctx(bookingId))).json()).booking
    expect(await booking()).toMatchObject({ timePreference: 'after_school', startsAt: null, status: 'requested' })
    const rejected = await orgAction(org, bookingId, { action: 'confirm' })
    expect(rejected.status).toBe(409)
    expect((await rejected.json()).error.code).toBe('time_proposal_required')
    const proposedAt = inDays(4).toISOString()
    expect((await orgAction(org, bookingId, { action: 'propose_time', proposedAt })).status).toBe(200)
    const accepted = await studentPatch(req(`${B}/bookings/${bookingId}`, { method: 'PATCH', body: { action: 'accept_time' }, cookie }), ctx(bookingId))
    expect(accepted.status).toBe(200)
    expect(await booking()).toMatchObject({ status: 'confirmed', startsAt: proposedAt })
  })
})

describe('short task with a group review', () => {
  beforeEach(resetDb)

  it('requires a task, a scheduled group and at least two seats, then shows the format in the catalog', async () => {
    const host = await makeOrg()
    const create = (extra: object) => orgCreateOpp(req(`${B}/org/opportunities`, {
      body: { ...goodOpp, kind: 'micro_task', groupReview: true, ...extra }, cookie: asOrg(host),
    }))
    expect((await create({})).status).toBe(400)
    expect((await create({ taskBrief: 'QA', capacity: 1 })).status).toBe(400)
    expect((await create({ taskBrief: 'QA', groupFormat: 'phone' })).status).toBe(400)
    const published = await create({ taskBrief: 'QA', capacity: 2 })
    expect(published.status).toBe(201)
    const { id } = await published.json()
    const publicResponse = await openList(req(`${B}/opportunities`, { method: 'GET' }))
    expect((await publicResponse.json()).opportunities).toContainEqual(expect.objectContaining({ id, groupReview: true }))
  })
})
