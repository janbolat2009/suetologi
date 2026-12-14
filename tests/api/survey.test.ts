import { beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as survey } from '@/app/api/survey/route'
import { db } from '@/server/db'
import { resetDb } from '../helpers/db'

const answer = { ageBand: '16-17', plan5: 'unknown', contacts: '0', employers: '0', reasons: ['study'], tryDay: 'yes', barrier: 'awkward' }
/** Every answer from the same school Wi-Fi address. */
const fromSchool = () =>
  new NextRequest('http://localhost/api/survey', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.77' },
    body: JSON.stringify(answer),
  })

describe('survey from one classroom', () => {
  beforeEach(resetDb)

  it('a whole class behind one address can answer; the limit only stops a flood', async () => {
    for (let i = 0; i < 60; i++) expect((await survey(fromSchool())).status).toBe(201)
    expect((await survey(fromSchool())).status).toBe(429)
    const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from survey_responses`
    expect(n).toBe(60)
  })
})
