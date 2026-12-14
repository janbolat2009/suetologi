import { beforeEach, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { GET as lesson } from '@/app/api/lesson/route'
import { GET as nextInvitations } from '@/app/api/opportunities/next/route'
import { POST as createSession } from '@/app/api/sessions/route'
import { POST as book } from '@/app/api/bookings/route'
import { GET as availability } from '@/app/api/opportunities/[id]/route'
import { db } from '@/server/db'
import { makeOpportunity, makeOrg } from '../helpers/factories'
import { resetDb } from '../helpers/db'

beforeEach(resetDb)

it('lists only open lesson invitations from verified real hosts that accept teens', async () => {
  const date = new Date(Date.now() + 86_400_000)
  const real = await makeOrg()
  await db()`update orgs set accepts_teens = true where id = ${real}`
  const id = await makeOpportunity({ orgId: real, startsAt: date, titleKk: 'Топтық сынама' })
  await makeOpportunity({ orgId: real, startsAt: date, isDemo: true })
  await makeOpportunity({ orgId: real, startsAt: date, status: 'closed' })
  await makeOpportunity({ orgId: real })
  await makeOpportunity({ orgId: await makeOrg({ status: 'pending' }), startsAt: date })
  const response = await lesson(new NextRequest('http://localhost/api/lesson?lang=kk'))
  expect(response.status).toBe(200)
  expect((await response.json()).invitations).toEqual([expect.objectContaining({ id, title: 'Топтық сынама' })])
  expect((await lesson(new NextRequest('http://localhost/api/lesson?lang=en'))).status).toBe(400)
})

it('offers available related visits for a stale QR without exposing drafts or test substitutes', async () => {
  const host = await makeOrg()
  const old = await makeOpportunity({ orgId: host, status: 'closed', tags: ['it'] })
  const replacement = await makeOpportunity({ orgId: host, tags: ['it'] })
  const draft = await makeOpportunity({ orgId: host, status: 'draft', tags: ['it'] })
  const blocked = await makeOpportunity({ orgId: await makeOrg({ status: 'blocked' }) })
  await makeOpportunity({ orgId: host, tags: ['it'], isDemo: true })
  const lookup = (id: string) => availability(new NextRequest(`http://localhost/api/opportunities/${id}`), { params: Promise.resolve({ id }) })
  const response = await lookup(old)
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ reason: 'closed', opportunity: null, alternatives: [{ id: replacement }] })
  expect((await lookup(draft)).status).toBe(404)
  expect((await lookup(blocked)).status).toBe(404)
  expect((await (await lookup(replacement)).json()).opportunity.id).toBe(replacement)
})

it('suggests a new visit only after a meeting completed by this student', async () => {
  const host = await makeOrg()
  const occasion = await makeOpportunity({ orgId: host, tags: ['engineering'] })
  const alternative = await makeOpportunity({ orgId: host, tags: ['engineering'], titleKk: 'Келесі сынама' })
  await makeOpportunity({ orgId: host, tags: ['engineering'], isDemo: true })
  const session = await createSession(new NextRequest('http://localhost/api/sessions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ lang: 'kk', gradeBand: '10', interests: ['it'], baselineContacts: 0 }),
  }))
  expect(session.status).toBe(201)
  const cookie = session.headers.get('set-cookie')!.split(';')[0]!
  const read = (auth?: string, lang = 'kk') => nextInvitations(new NextRequest(`http://localhost/api/opportunities/next?lang=${lang}`, {
    headers: auth ? { cookie: auth } : {},
  }))
  expect((await read()).status).toBe(401)
  expect((await read(cookie, 'de')).status).toBe(400)
  const booked = await book(new NextRequest('http://localhost/api/bookings', {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ opportunityId: occasion, idempotencyKey: crypto.randomUUID() }),
  }))
  expect(booked.status).toBe(201)
  expect(await (await read(cookie)).json()).toEqual({ afterMeeting: false, invitations: [] })
  const { bookingId } = await booked.json()
  await db()`update bookings set status = 'completed', org_completed_at = now() where id = ${bookingId}`
  const result = await read(cookie)
  expect(result.headers.get('cache-control')).toBe('private, no-store')
  expect(await result.json()).toEqual({ afterMeeting: true, invitations: [expect.objectContaining({ id: alternative, title: 'Келесі сынама' })] })
})
