import 'server-only'
import { db } from '@/server/db'
import { hashIp } from '@/server/crypto'

/** true while `key` has made at most `limit` calls in the current window of `windowSec` seconds. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const [row] = await db()<{ ok: boolean }[]>`select hit_rate_limit(${key}, ${limit}, ${windowSec}) as ok`
  return row?.ok ?? false
}

const first = (value: string | null) => value?.split(',')[0]?.trim() || null

/**
 * The client's IP, only from a header a trusted proxy wrote. On Vercel (VERCEL=1 at runtime) the
 * platform overwrites X-Forwarded-For with the client's address and does not pass on what the
 * client sent ("to prevent IP spoofing", vercel.com/docs/headers/request-headers). Anywhere else
 * these headers are the client's own words, so they are ignored: null, and every request shares
 * one key. TRUST_PROXY_HEADERS=1 is for tests and a server behind its own proxy that sets the header.
 */
export function clientIp(request: Request): string | null {
  const h = request.headers
  if (process.env.VERCEL === '1') return first(h.get('x-forwarded-for')) ?? first(h.get('x-vercel-forwarded-for'))
  if (process.env.TRUST_PROXY_HEADERS === '1') return first(h.get('x-forwarded-for'))
  return null
}

/** Hashed client IP for rate limits; one shared key when the address cannot be trusted (a fake header buys nothing). */
export function clientKey(request: Request): string {
  return hashIp(clientIp(request) ?? 'untrusted')
}
