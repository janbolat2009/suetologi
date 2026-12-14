import 'server-only'
import { db } from '@/server/db'
import { HttpError } from '@/server/http'
import { ACTIVE_STATUSES, type BookingStatus } from '@/lib/booking/state'
import { questionsFor } from '@/lib/booking/questions'

/** The student's picked questions and which ones fit; someone else's booking is null. */
export async function getStudentQuestions(sessionId: string, bookingId: string): Promise<{ picked: string[]; options: string[] } | null> {
  const [r] = await db()<{ kind: string; ids: string[] }[]>`
    select o.kind::text as kind, b.question_ids as ids
    from bookings b join opportunities o on o.id = b.opportunity_id
    where b.id = ${bookingId} and b.session_id = ${sessionId}`
  return r ? { picked: r.ids, options: questionsFor(r.kind) } : null
}

/** Saves the picked ids while the booking is active. Ids that do not fit this invitation are rejected. */
export async function setStudentQuestions(sessionId: string, bookingId: string, ids: string[]): Promise<string[]> {
  return db().begin(async (tx) => {
    const [r] = await tx<{ kind: string; status: BookingStatus }[]>`
      select o.kind::text as kind, b.status::text as status
      from bookings b join opportunities o on o.id = b.opportunity_id
      where b.id = ${bookingId} and b.session_id = ${sessionId} for update of b`
    if (!r) throw new HttpError(404, 'not_found')
    if (!ACTIVE_STATUSES.includes(r.status)) throw new HttpError(409, 'invalid_transition')
    const allowed = new Set(questionsFor(r.kind))
    if (ids.some((id) => !allowed.has(id))) throw new HttpError(400, 'validation_failed')
    await tx`update bookings set question_ids = ${ids}, updated_at = now() where id = ${bookingId}`
    return ids
  })
}

/** Picked questions of this organization's bookings only, by booking id. */
export async function listOrgQuestions(orgId: string): Promise<Record<string, string[]>> {
  const rows = await db()<{ id: string; ids: string[] }[]>`
    select b.id, b.question_ids as ids
    from bookings b join opportunities o on o.id = b.opportunity_id
    where o.org_id = ${orgId} and cardinality(b.question_ids) > 0`
  return Object.fromEntries(rows.map((r) => [r.id, r.ids]))
}
