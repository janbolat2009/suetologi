import { NextResponse, type NextRequest } from 'next/server'
import { handle, HttpError } from '@/server/http'
import { listLessonInvitations } from '@/server/repos/opportunities'
import { opportunityLocaleSchema } from '@/lib/validation/opportunity'

export const GET = handle(async (request: NextRequest) => {
  const locale = opportunityLocaleSchema.safeParse(request.nextUrl.searchParams.get('lang') ?? undefined)
  if (!locale.success) throw new HttpError(400, 'validation_failed')
  return NextResponse.json({ invitations: await listLessonInvitations(locale.data) })
})
