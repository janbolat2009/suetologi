import { NextResponse, type NextRequest } from 'next/server'
import { handle, HttpError, readJson } from '@/server/http'
import { clientKey, rateLimit } from '@/server/rate-limit'
import { readStaffToken, STAFF_COOKIE } from '@/server/auth'
import { getSessionFromRequest } from '@/server/session'
import { demandSchema } from '@/lib/validation/opportunity-demand'
import { recordOpportunityDemand } from '@/server/repos/opportunity-demand'

export const POST = handle(async (request: NextRequest) => {
  const input = await readJson(request, demandSchema)
  if (!(await rateLimit(`opportunity-demand:${clientKey(request)}`, 30, 3600))) throw new HttpError(429, 'rate_limited')
  const staff = readStaffToken(request.cookies.get(STAFF_COOKIE)?.value)
  const session = await getSessionFromRequest(request)
  const test = staff !== null || session?.isDemo === true
  if (!test) await recordOpportunityDemand(input)
  return NextResponse.json({ ok: true, test }, { status: 201 })
})
