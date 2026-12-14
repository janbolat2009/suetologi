import { NextResponse, type NextRequest } from 'next/server'
import { handle, HttpError } from '@/server/http'
import { getSessionFromRequest } from '@/server/session'
import { requestSeesDemo } from '@/server/viewer'
import { getNextInvitations } from '@/server/repos/opportunities'
import { opportunityLocaleSchema } from '@/lib/validation/opportunity'

export const GET = handle(async (request: NextRequest) => {
  const session = await getSessionFromRequest(request)
  if (!session) throw new HttpError(401, 'unauthorized')
  const locale = opportunityLocaleSchema.safeParse(request.nextUrl.searchParams.get('lang') ?? session.lang)
  if (!locale.success) throw new HttpError(400, 'validation_failed')
  return NextResponse.json(await getNextInvitations(session, locale.data, { showDemo: await requestSeesDemo(request, session) }), { headers: { 'cache-control': 'private, no-store' } })
})
