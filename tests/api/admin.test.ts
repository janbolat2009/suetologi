import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as login } from '@/app/api/admin/login/route'
import { GET as listOrgs, POST as createOrg } from '@/app/api/admin/orgs/route'
import { PATCH as patchOrg } from '@/app/api/admin/orgs/[id]/route'
import { POST as createOpp } from '@/app/api/admin/opportunities/route'
import { POST as resetDemo } from '@/app/api/admin/demo/reset/route'
import { POST as quickDemo } from '@/app/api/admin/demo/quick/route'
import { hashPassword } from '@/server/auth'
import { db } from '@/server/db'
import { resetDb } from '../helpers/db'
import { makeOrg } from '../helpers/factories'

const B = 'http://localhost/api/admin'
let ip = 0

function req(url: string, init: { method?: string; body?: unknown; cookie?: string; type?: string } = {}) {
  const headers = new Headers({ 'content-type': init.type ?? 'application/json', 'x-forwarded-for': `10.0.0.${++ip % 250}` })
  if (init.cookie) headers.set('cookie', init.cookie)
  return new NextRequest(url, { method: init.method ?? 'POST', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) })
}
const params = (id: string) => ({ params: Promise.resolve({ id }) })

async function loginAs(password: string): Promise<string> {
  const res = await login(req(`${B}/login`, { body: { password } }))
  expect(res.status).toBe(200)
  return res.headers.get('set-cookie')!.match(/tandau_staff=[^;]+/)![0]
}

const orgBody = { name: 'Аптека на Металлургов', kind: 'business', tags: ['medicine'], source: 'звонок 13.12, согласие владельца' }

beforeAll(async () => {
  process.env.ADMIN_PASSWORD_HASH = await hashPassword('correct horse battery staple')
  process.env.DEMO_PASSWORD = 'demo-pass'
})

describe('staff login', () => {
  beforeEach(resetDb)

  it('admin and demo passwords give different roles; a wrong password gives 401', async () => {
    expect((await login(req(`${B}/login`, { body: { password: 'nope' } }))).status).toBe(401)
    const admin = await login(req(`${B}/login`, { body: { password: 'correct horse battery staple' } }))
    expect((await admin.json()).role).toBe('admin')
    expect(admin.headers.get('set-cookie')).toMatch(/HttpOnly.*|SameSite=strict/i)
    expect((await (await login(req(`${B}/login`, { body: { password: 'demo-pass' } }))).json()).role).toBe('demo')
  })

  it('admin API without a staff cookie is 401, a forged cookie too', async () => {
    expect((await listOrgs(req(`${B}/orgs`, { method: 'GET' }))).status).toBe(401)
    expect((await listOrgs(req(`${B}/orgs`, { method: 'GET', cookie: 'tandau_staff=admin.9999999999.abc' }))).status).toBe(401)
  })

  it('rejects non-JSON posts (a form on another site cannot act as the admin)', async () => {
    const cookie = await loginAs('correct horse battery staple')
    const res = await createOrg(req(`${B}/orgs`, { body: orgBody, cookie, type: 'application/x-www-form-urlencoded' }))
    expect(res.status).toBe(415)
  })
})

describe('demo role limits', () => {
  beforeEach(resetDb)

  it('an organization created by the demo role is always test data', async () => {
    const cookie = await loginAs('demo-pass')
    const res = await createOrg(req(`${B}/orgs`, { body: { ...orgBody, isDemo: false }, cookie }))
    expect(res.status).toBe(201)
    const [row] = await db()<{ is_demo: boolean }[]>`select is_demo from orgs`
    expect(row!.is_demo).toBe(true)
  })

  it('cannot verify, block or edit a real organization, and does not see real ones', async () => {
    const realId = await makeOrg({ status: 'pending' })
    const cookie = await loginAs('demo-pass')
    expect((await patchOrg(req(`${B}/orgs/${realId}`, { method: 'PATCH', body: { verifiedStatus: 'verified' }, cookie }), params(realId))).status).toBe(403)
    const list = await (await listOrgs(req(`${B}/orgs`, { method: 'GET', cookie }))).json()
    expect(list.orgs).toEqual([])
  })

  it('cannot add an invitation to a real organization', async () => {
    const realId = await makeOrg()
    const cookie = await loginAs('demo-pass')
    const res = await createOpp(req(`${B}/opportunities`, { body: { orgId: realId, kind: 'job_shadow', titleRu: 'День в аптеке', durationMinutes: 120, capacity: 2, groupFormat: 'group' }, cookie }))
    expect(res.status).toBe(403)
  })
})

describe('admin actions', () => {
  beforeEach(resetDb)

  it('admin verifies an organization and the verifier is recorded', async () => {
    const id = await makeOrg({ status: 'pending' })
    const cookie = await loginAs('correct horse battery staple')
    const res = await patchOrg(req(`${B}/orgs/${id}`, { method: 'PATCH', body: { verifiedStatus: 'verified', verificationNote: 'звонок владельцу' }, cookie }), params(id))
    expect(res.status).toBe(200)
    const [row] = await db()<{ verified_status: string; verified_by: string; verified_at: Date | null }[]>`select verified_status, verified_by, verified_at from orgs`
    expect(row).toMatchObject({ verified_status: 'verified', verified_by: 'admin' })
    expect(row!.verified_at).not.toBeNull()
  })

  it('a point on the map is set, refused outside Kazakhstan, and cleared with null', async () => {
    const id = await makeOrg({ status: 'verified' })
    const cookie = await loginAs('correct horse battery staple')
    const patch = (body: unknown) => patchOrg(req(`${B}/orgs/${id}`, { method: 'PATCH', body, cookie }), params(id))
    expect((await patch({ lat: 50.0547, lng: 72.9647 })).status).toBe(200)
    expect((await patch({ lat: 55.75, lng: 37.62 })).status).toBe(400)
    const point = async () => (await db()<{ lat: number | null; lng: number | null }[]>`select lat, lng from orgs where id = ${id}`)[0]
    expect(await point()).toEqual({ lat: 50.0547, lng: 72.9647 })
    expect((await patch({ lat: null, lng: null })).status).toBe(200)
    expect(await point()).toEqual({ lat: null, lng: null })
  })

  it('an organization without a source is rejected', async () => {
    const cookie = await loginAs('correct horse battery staple')
    expect((await createOrg(req(`${B}/orgs`, { body: { ...orgBody, source: '' }, cookie }))).status).toBe(400)
  })

  it('quick demo creates a verified test organization with an invitation in one go', async () => {
    const cookie = await loginAs('demo-pass')
    const res = await quickDemo(req(`${B}/demo/quick`, { body: {}, cookie }))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.orgId).toBeTruthy()
    expect(body.opportunityId).toBeTruthy()
    const [o] = await db()<{ is_demo: boolean; verified_status: string }[]>`select is_demo, verified_status from orgs`
    expect(o).toEqual({ is_demo: true, verified_status: 'verified' })
    // No fixed date: the jury path in the README marks the meeting «Состоялось» right after confirming it.
    const [opp] = await db()<{ starts_at: Date | null; status: string; is_demo: boolean }[]>`select starts_at, status::text as status, is_demo from opportunities where id = ${body.opportunityId}`
    expect(opp).toEqual({ starts_at: null, status: 'published', is_demo: true })
  })

  it('reset_demo keeps real organizations and removes only test data', async () => {
    const real1 = await makeOrg()
    const real2 = await makeOrg()
    for (let i = 0; i < 3; i++) await makeOrg({ isDemo: true })
    await db()`insert into opportunities (place_id, org_id, kind, title_ru, duration_minutes, capacity, group_format) values ('temirtau', ${real1}, 'job_shadow', 'Реальный слот', 60, 2, 'group')`
    const cookie = await loginAs('correct horse battery staple')
    const res = await resetDemo(req(`${B}/demo/reset`, { body: {}, cookie }))
    expect(res.status).toBe(200)
    expect((await res.json()).deleted.orgs).toBe(3)
    const left = await db()<{ id: string }[]>`select id from orgs order by id`
    expect(left.map((r) => r.id).sort()).toEqual([real1, real2].sort())
    const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from opportunities`
    expect(n).toBe(1)
  })
})

describe('the public demo password cannot wipe other jurors\' test data', () => {
  beforeEach(resetDb)

  it('reset is team-only: the demo login gets 403 and test data stays', async () => {
    await makeOrg({ isDemo: true })
    const cookie = await loginAs('demo-pass')
    const res = await resetDemo(req(`${B}/demo/reset`, { body: {}, cookie }))
    expect(res.status).toBe(403)
    const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from orgs where is_demo`
    expect(n).toBe(1)
  })
})

describe('the public demo password cannot flood the database', () => {
  beforeEach(resetDb)

  it('demo writes from one address stop at the hourly limit; reads and the admin are not limited', async () => {
    const demo = await loginAs('demo-pass')
    const admin = await loginAs('correct horse battery staple')
    const fixed = (cookie: string, method = 'PATCH') =>
      new NextRequest(`${B}/orgs/x`, {
        method,
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.18.0.1', cookie },
        body: method === 'GET' ? undefined : JSON.stringify({ name: 'Демо' }),
      })
    // Not a uuid: each call stops at 404 right after the role check, so only the limit is measured.
    for (let i = 0; i < 200; i++) expect((await patchOrg(fixed(demo), params('x'))).status).toBe(404)
    const over = await patchOrg(fixed(demo), params('x'))
    expect(over.status).toBe(429)
    expect((await over.json()).error.code).toBe('rate_limited')
    expect((await listOrgs(fixed(demo, 'GET'))).status).toBe(200)
    expect((await patchOrg(fixed(admin), params('x'))).status).toBe(404)
  })
})
