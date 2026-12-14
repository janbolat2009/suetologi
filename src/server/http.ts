import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { z } from 'zod'

/** An error that becomes a JSON response: { error: { code, messageKey } }. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    public messageKey: string = `errors.${code}`,
  ) {
    super(code)
  }
}

export function errorResponse(status: number, code: string, messageKey = `errors.${code}`): Response {
  // 503 means "the database is busy or unreachable": the client may try again in a few seconds.
  return Response.json({ error: { code, messageKey } }, { status, headers: status === 503 ? { 'retry-after': '5' } : undefined })
}

/** No connection to Postgres or the pooler is full: worth retrying, not a bug in the request. */
const UNAVAILABLE = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'CONNECT_TIMEOUT',
  'CONNECTION_CLOSED', 'CONNECTION_ENDED', 'CONNECTION_DESTROYED',
  '08000', '08001', '08003', '08004', '08006', // connection exceptions
  '53300', // too many connections
  '57P01', '57P02', '57P03', // server shutting down / cannot connect now
  '40001', '40P01', // serialization failure, deadlock: safe to retry
])

/** Postgres errors that say something about the request, mapped to the API's error codes. */
export function databaseError(error: unknown): HttpError | null {
  const code = (error as { code?: unknown } | null)?.code
  if (typeof code !== 'string') return null
  if (UNAVAILABLE.has(code)) return new HttpError(503, 'db_unavailable')
  if (code === '23505' || code === '23503') return new HttpError(409, 'conflict') // duplicate / referenced row gone
  if (code === '23514' || code === '23502' || code.startsWith('22')) return new HttpError(400, 'validation_failed') // check, not null, bad value
  return null
}

/**
 * What goes to the logs: the kind of error and where, never values. A PostgresError's `detail`
 * can hold a whole row ("Failing row contains (…)") and its message can quote the bad value.
 */
function logSafe(error: unknown): void {
  const e = error as { name?: unknown; code?: unknown; table_name?: unknown; constraint_name?: unknown; routine?: unknown; stack?: unknown }
  if (e && typeof e === 'object' && (e.name === 'PostgresError' || typeof e.code === 'string')) {
    console.error('api error', { name: e.name, code: e.code, table: e.table_name, constraint: e.constraint_name, routine: e.routine })
  } else {
    console.error('api error', error instanceof Error ? (error.stack ?? error.message) : typeof error)
  }
}

const MAX_BODY_BYTES = 16 * 1024

/**
 * The body as UTF-8 text, reading at most `limit` bytes: the stream is cancelled as soon as it
 * passes the limit, so a chunked body or a false Content-Length cannot make the server hold more.
 */
async function readCapped(request: Request, limit: number): Promise<string> {
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await reader.cancel().catch(() => {})
        throw new HttpError(413, 'body_too_large')
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(size)
    let at = 0
    for (const chunk of chunks) {
      bytes.set(chunk, at)
      at += chunk.byteLength
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(400, 'invalid_body')
  } finally {
    reader.releaseLock()
  }
}

/** Reads and validates a JSON body. Rejects other content types and bodies over 16 KB. */
export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  // Only JSON: a plain HTML form on another site cannot send it, which blocks cross-site form posts.
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'unsupported_media_type')
  }
  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > MAX_BODY_BYTES) throw new HttpError(413, 'body_too_large')
  const raw = await readCapped(request, MAX_BODY_BYTES)
  let data: unknown
  try {
    data = raw ? JSON.parse(raw) : {}
  } catch {
    throw new HttpError(400, 'invalid_json')
  }
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new HttpError(400, 'validation_failed')
  return parsed.data
}

/** Wraps a route handler: HttpError -> JSON error, known database errors -> 409/400/503, anything else -> 500 without details. */
export function handle<Args extends unknown[]>(
  fn: (...args: Args) => Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args: Args) => {
    try {
      return await fn(...args)
    } catch (error) {
      // Next.js signals (prerender bail-out, redirect, notFound) must pass through untouched.
      unstable_rethrow(error)
      if (error instanceof HttpError) return errorResponse(error.status, error.code, error.messageKey)
      logSafe(error)
      const known = databaseError(error)
      if (known) return errorResponse(known.status, known.code, known.messageKey)
      return errorResponse(500, 'internal')
    }
  }
}
