import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as login } from '@/app/api/admin/login/route'
import { clientKey } from '@/server/rate-limit'
import { resetDb } from '../helpers/db'

const at = (headers: Record<string, string>) => new NextRequest('http://localhost/api/admin/login', { method: 'POST', headers })

/**
 * The login limit is keyed by the client's IP. Only a header a trusted proxy sets may name it:
 * on Vercel the platform overwrites X-Forwarded-For (docs: "Request headers"), anywhere else
 * the client writes it, and a new fake address per try must not buy new tries.
 */
describe('which address the rate limits see', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('outside Vercel, forwarded headers are the client\'s own words: ignored, every request shares one key', () => {
    vi.stubEnv('VERCEL', '')
    vi.stubEnv('TRUST_PROXY_HEADERS', '')
    const keys = new Set([
      clientKey(at({ 'x-forwarded-for': '203.0.113.1' })),
      clientKey(at({ 'x-forwarded-for': '203.0.113.2, 10.0.0.1' })),
      clientKey(at({ 'x-real-ip': '198.51.100.7' })),
      clientKey(at({ 'x-vercel-forwarded-for': '198.51.100.8' })),
      clientKey(at({})),
    ])
    expect(keys.size).toBe(1)
  })

  it('on Vercel, the address comes from X-Forwarded-For, which the platform overwrites; a client\'s x-real-ip does not override it', () => {
    vi.stubEnv('VERCEL', '1')
    const a = clientKey(at({ 'x-forwarded-for': '203.0.113.1', 'x-real-ip': '198.51.100.7' }))
    expect(a).toBe(clientKey(at({ 'x-forwarded-for': '203.0.113.1', 'x-real-ip': '192.0.2.99' })))
    expect(a).not.toBe(clientKey(at({ 'x-forwarded-for': '203.0.113.2' })))
  })

  it('TRUST_PROXY_HEADERS=1 (tests, a server behind its own proxy) reads the first X-Forwarded-For entry', () => {
    vi.stubEnv('VERCEL', '')
    vi.stubEnv('TRUST_PROXY_HEADERS', '1')
    expect(clientKey(at({ 'x-forwarded-for': '203.0.113.1, 10.0.0.1' }))).toBe(clientKey(at({ 'x-forwarded-for': '203.0.113.1' })))
    expect(clientKey(at({ 'x-forwarded-for': '203.0.113.1' }))).not.toBe(clientKey(at({ 'x-forwarded-for': '203.0.113.2' })))
  })
})

describe('admin login on a server that does not trust forwarded headers', () => {
  beforeEach(async () => {
    await resetDb()
    vi.stubEnv('VERCEL', '')
    vi.stubEnv('TRUST_PROXY_HEADERS', '')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('a new fake X-Forwarded-For per try does not reset the limit: the 11th wrong password in 15 minutes gets 429', async () => {
    const statuses: number[] = []
    for (let n = 1; n <= 11; n++) {
      const res = await login(new NextRequest('http://localhost/api/admin/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': `203.0.113.${n}` },
        body: JSON.stringify({ password: `wrong-${n}` }),
      }))
      statuses.push(res.status)
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true)
    expect(statuses[10]).toBe(429)
  })
})
