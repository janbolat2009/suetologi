import { NextResponse, type NextRequest } from 'next/server'
import { handle, HttpError } from '@/server/http'
import { opportunityId, opportunityLocaleSchema } from '@/lib/validation/opportunity'
import { requestSeesDemo } from '@/server/viewer'
import { getInvitationAvailability } from '@/server/repos/opportunities'

export const GET = handle(async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const id = opportunityId((await params).id)
  if (!id) throw new HttpError(404, 'not_found')
  const locale = opportunityLocaleSchema.safeParse(request.nextUrl.searchParams.get('lang') ?? undefined)
  if (!locale.success) throw new HttpError(400, 'validation_failed')
  const result = await getInvitationAvailability(id, locale.data, { showDemo: await requestSeesDemo(request) })
  if (!result) throw new HttpError(404, 'not_found')
  return NextResponse.json(result)
})
