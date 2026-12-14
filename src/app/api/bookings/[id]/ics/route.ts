import { type NextRequest } from 'next/server'
import { z } from 'zod'
import { handle, HttpError } from '@/server/http'
import { getSessionFromRequest } from '@/server/session'
import { getStudentBooking } from '@/server/repos/bookings'
import { buildIcs, canAddToCalendar } from '@/lib/booking/ics'

type Ctx = { params: Promise<{ id: string }> }

/**
 * The calendar file of the student's own confirmed booking. Someone else's booking, or one
 * that is not confirmed yet, does not exist here (404).
 */
export const GET = handle(async (request: NextRequest, { params }: Ctx) => {
  const session = await getSessionFromRequest(request)
  if (!session) throw new HttpError(401, 'unauthorized')
  const { id } = await params
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, 'not_found')
  const b = await getStudentBooking(session.id, id, session.lang)
  if (!b || !canAddToCalendar(b)) throw new HttpError(404, 'not_found')
  const body = buildIcs({
    bookingId: b.id,
    title: b.title,
    startsAt: b.startsAt,
    durationMinutes: b.durationMinutes,
    locationText: b.locationText,
    description: [b.hostName, b.taskBrief].filter(Boolean).join('\n') || null,
  })
  return new Response(body, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `attachment; filename="tandau-${b.id.slice(0, 8)}.ics"`,
      'cache-control': 'private, max-age=0, must-revalidate',
    },
  })
})
