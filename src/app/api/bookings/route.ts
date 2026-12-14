import { NextResponse, type NextRequest } from 'next/server'
import { handle, HttpError, readJson } from '@/server/http'
import { rateLimit } from '@/server/rate-limit'
import { getSessionFromRequest } from '@/server/session'
import { createBooking } from '@/server/repos/bookings'
import { bookingCreateSchema } from '@/lib/validation/booking'
import { notifyLater } from '@/server/telegram'
import { requestSeesDemo } from '@/server/viewer'

/** Books a seat. 201 with the parent link path (shown once), 409 with a reason when it cannot. */
export const POST = handle(async (request: NextRequest) => {
  const session = await getSessionFromRequest(request)
  if (!session) throw new HttpError(401, 'unauthorized')
  if (!(await rateLimit(`booking:create:${session.id}`, 20, 3600))) throw new HttpError(429, 'rate_limited')
  const input = await readJson(request, bookingCreateSchema)
  const { bookingId, parentToken } = await createBooking(session, input.opportunityId, input, { showDemo: await requestSeesDemo(request, session) })
  if (parentToken) notifyLater({ type: 'booking_created', bookingId }, new URL(request.url).origin)
  return NextResponse.json(
    { bookingId, parentPath: parentToken ? `/${session.lang}/p/${parentToken}` : null },
    { status: 201 },
  )
})
