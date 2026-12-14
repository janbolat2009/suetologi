import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { beforeEach, expect, it } from 'vitest'
import { POST as requestDemand } from '@/app/api/opportunity-demand/route'
import { GET as report } from '@/app/api/admin/opportunity-demand/route'
import { staffToken } from '@/server/auth'
import { resetDb } from '../helpers/db'

beforeEach(resetDb)

it('deduplicates anonymous requests, excludes demo traffic, and restricts aggregate access to admins', async () => {
  const requestId = randomUUID()
  const input = { requestId, interest: 'creative', kind: 'job_shadow', timePreference: 'after_school' }
  const post = (body: unknown, role?: 'demo') => requestDemand(new NextRequest('http://localhost/api/opportunity-demand', {
    method: 'POST', body: JSON.stringify(body), headers: {
      'content-type': 'application/json', ...(role ? { cookie: `tandau_staff=${staffToken(role)}` } : {}),
    },
  }))
  const get = (role?: 'admin' | 'demo') => report(new NextRequest('http://localhost/api/admin/opportunity-demand', {
    headers: role ? { cookie: `tandau_staff=${staffToken(role)}` } : {},
  }))
  expect((await post({ ...input, phone: 'not allowed' })).status).toBe(400)
  expect((await post(input)).status).toBe(201)
  expect((await post(input)).status).toBe(201)
  expect(await (await post({ ...input, requestId: randomUUID() }, 'demo')).json()).toEqual({ ok: true, test: true })
  expect((await get()).status).toBe(401)
  expect((await get('demo')).status).toBe(403)
  expect(await (await get('admin')).json()).toEqual({ groups: [] })
  await post({ ...input, requestId: randomUUID() })
  await post({ ...input, requestId: randomUUID() })
  expect(await (await get('admin')).json()).toEqual({
    groups: [{ interest: 'creative', kind: 'job_shadow', timePreference: 'after_school', count: 3 }],
  })
})
