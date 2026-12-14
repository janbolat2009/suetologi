import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { HttpError, readJson } from '@/server/http'

const schema = z.object({ text: z.string() })
const LIMIT = 16 * 1024

/** A request whose body arrives in chunks and has no Content-Length, like a chunked upload. */
function streamed(chunks: Uint8Array[]) {
  let pulled = 0
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled < chunks.length) controller.enqueue(chunks[pulled++])
      else controller.close()
    },
  })
  const request = new Request('http://localhost/api/x', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    duplex: 'half',
  } as RequestInit)
  return { request, pulled: () => pulled }
}

const status = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (e: unknown) => (e instanceof HttpError ? `${e.status} ${e.code}` : String(e)),
  )

describe('readJson reads at most 16 KB of a body', () => {
  it('a chunked body with no Content-Length is cut off once it passes the limit, without reading the rest', async () => {
    const chunk = new Uint8Array(4096).fill(0x20) // spaces: valid JSON padding
    const { request, pulled } = streamed(Array.from({ length: 1000 }, () => chunk)) // about 4 MB on offer
    expect(await status(readJson(request, schema))).toBe('413 body_too_large')
    expect(pulled()).toBeLessThanOrEqual(LIMIT / 4096 + 2)
  })

  it('a lying Content-Length does not let a bigger body through', async () => {
    const request = new Request('http://localhost/api/x', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '10' },
      body: JSON.stringify({ text: 'a'.repeat(LIMIT) }),
    })
    expect(await status(readJson(request, schema))).toBe('413 body_too_large')
  })

  it('the limit counts bytes, not letters: 9,000 Cyrillic letters are 18,000 bytes', async () => {
    const { request } = streamed([new TextEncoder().encode(JSON.stringify({ text: 'ж'.repeat(9000) }))])
    expect(await status(readJson(request, schema))).toBe('413 body_too_large')
  })

  it('a body under the limit, split mid-letter across chunks, is read whole', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ text: 'Сәлем, Теміртау' }))
    const cut = bytes.indexOf(0xd3) + 1 // inside the two bytes of «ә»
    const { request } = streamed([bytes.slice(0, cut), bytes.slice(cut)])
    expect(await readJson(request, schema)).toEqual({ text: 'Сәлем, Теміртау' })
  })

  it('bytes that are not UTF-8 are a bad body, not garbled text', async () => {
    const { request } = streamed([new Uint8Array([0x7b, 0x22, 0x74, 0x22, 0x3a, 0x22, 0xff, 0x22, 0x7d])])
    expect(await status(readJson(request, z.object({ t: z.string() })))).toBe('400 invalid_body')
  })

  it('an empty body is an empty object, as before', async () => {
    const { request } = streamed([])
    expect(await readJson(request, z.object({}))).toEqual({})
  })
})
