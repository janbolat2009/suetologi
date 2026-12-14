import { NextResponse, type NextRequest } from 'next/server'
import { handle, HttpError, readJson } from '@/server/http'
import { clientKey, rateLimit } from '@/server/rate-limit'
import { readStaffToken, STAFF_COOKIE } from '@/server/auth'
import { saveSurvey } from '@/server/repos/survey'
import { surveySchema } from '@/lib/survey'

/**
 * Per address per hour. A whole class answers from one school Wi-Fi (or one carrier address),
 * so the limit is sized for a class plus a margin, the same as creating sessions.
 */
const SURVEY_PER_HOUR = 60

/** Anonymous survey: no session, no free text. A phone with a staff cookie answers as test data. */
export const POST = handle(async (request: NextRequest) => {
  if (!(await rateLimit(`survey:${clientKey(request)}`, SURVEY_PER_HOUR, 3600))) throw new HttpError(429, 'rate_limited')
  const answer = await readJson(request, surveySchema)
  const staff = readStaffToken(request.cookies.get(STAFF_COOKIE)?.value)
  await saveSurvey(answer, staff !== null)
  return NextResponse.json({ ok: true, test: staff !== null }, { status: 201 })
})
