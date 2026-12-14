import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { handle, HttpError, readJson } from '@/server/http'
import { getSessionFromRequest } from '@/server/session'
import { setStudentQuestions } from '@/server/repos/booking-questions'
import { questionIdsSchema } from '@/lib/booking/questions'

type Ctx = { params: Promise<{ id: string }> }

/** The student picks up to 3 ready questions for the meeting. Someone else's booking is 404. */
export const PUT = handle(async (request: NextRequest, { params }: Ctx) => {
  const session = await getSessionFromRequest(request)
  if (!session) throw new HttpError(401, 'unauthorized')
  const { id } = await params
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, 'not_found')
  const { questionIds } = await readJson(request, questionIdsSchema)
  return NextResponse.json({ questionIds: await setStudentQuestions(session.id, id, questionIds) })
})
