import { NextResponse, type NextRequest } from 'next/server'
import { handle, HttpError, readJson } from '@/server/http'
import { clientKey, rateLimit } from '@/server/rate-limit'
import { getSessionFromRequest } from '@/server/session'
import { createComplaint } from '@/server/repos/complaints'
import { complaintSchema } from '@/lib/validation/booking'
import { complaintAlertLater } from '@/server/telegram'

/** Anyone (student or parent) can complain; no account needed. */
export const POST = handle(async (request: NextRequest) => {
  if (!(await rateLimit(`complaint:${clientKey(request)}`, 10, 3600))) throw new HttpError(429, 'rate_limited')
  const input = await readJson(request, complaintSchema)
  const session = await getSessionFromRequest(request)
  const saved = await createComplaint(input, session?.id ?? null)
  // The team learns at once, not when someone opens the admin. Test data never pings the team chat.
  if (!saved.isDemo) complaintAlertLater({ reason: input.reason, targetType: input.targetType, targetTitle: saved.targetTitle, hasText: !!input.text })
  return NextResponse.json({ id: saved.id }, { status: 201 })
})
