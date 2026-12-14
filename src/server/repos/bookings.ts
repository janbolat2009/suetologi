import 'server-only'
import { db } from '@/server/db'
import { HttpError } from '@/server/http'
import { hashSecret, randomToken } from '@/server/crypto'
import { isFutureProposal, type TimePreference } from '@/lib/booking/time-preference'
import { nextStatus, type BookingStatus } from '@/lib/booking/state'

/** A parent link works for 30 days: long enough to open it before and after the visit. */
const PARENT_LINK_DAYS = 30

function newParentToken() {
  const token = randomToken()
  return { token, hash: hashSecret(token), expires: new Date(Date.now() + PARENT_LINK_DAYS * 24 * 3600 * 1000) }
}

/**
 * Books a seat. Idempotent: the same key returns the same booking (parentToken is then
 * null: only its hash is stored, a new link is made on the booking page).
 *
 * Test and real never mix: a test invitation does not exist for a viewer who may not see it
 * (404), and a test session cannot book a real invitation (409 demo_mismatch), so a real
 * employer never gets a request from the jury and real metrics stay real.
 */
export async function createBooking(
  session: { id: string; isDemo: boolean },
  opportunityId: string,
  { idempotencyKey, nickname, timePreference }: { idempotencyKey: string; nickname?: string; timePreference?: TimePreference },
  { showDemo }: { showDemo: boolean },
): Promise<{ bookingId: string; parentToken: string | null }> {
  const [opp] = await db()<{ is_demo: boolean }[]>`select is_demo from opportunities where id = ${opportunityId}`
  if (!opp || (opp.is_demo && !showDemo)) throw new HttpError(404, 'not_found')
  if (opp.is_demo !== session.isDemo) throw new HttpError(409, 'demo_mismatch')
  const parent = newParentToken()
  return db().begin(async (tx) => {
    const [row] = await tx<{ booking_id: string | null; error: string | null }[]>`
      select * from book_opportunity(${opportunityId}, ${session.id}, ${idempotencyKey}, ${nickname ?? null}, ${parent.hash}, ${parent.expires})`
    if (!row?.booking_id || row.error) {
      const code = row?.error ?? 'internal'
      throw new HttpError(code === 'not_found' ? 404 : 409, code)
    }
    const [b] = await tx<{ fresh: boolean; canPropose: boolean }[]>`
      select b.parent_token_hash = ${parent.hash} as fresh, o.org_id is not null as "canPropose"
      from bookings b join opportunities o on o.id = b.opportunity_id where b.id = ${row.booking_id}`
    if (b?.fresh && timePreference) {
      if (!b.canPropose) throw new HttpError(400, 'validation_failed')
      await tx`update bookings set time_preference = ${timePreference} where id = ${row.booking_id}`
    }
    return { bookingId: row.booking_id, parentToken: b?.fresh ? parent.token : null }
  })
}

export type BookingView = {
  id: string
  status: BookingStatus
  nickname: string | null
  proposedAt: Date | null
  timePreference: TimePreference | null
  canAcceptProposal: boolean
  parentAckAt: Date | null
  createdAt: Date
  isDemo: boolean
  opportunityId: string
  title: string
  kind: string
  startsAt: Date | null
  durationMinutes: number
  locationText: string | null
  groupFormat: string
  taskBrief: string | null
  hostName: string
  hostFirstName: string | null
  hostVerified: boolean
  complaintChannel: string | null
  /** Host contact (mentor or organization), only after the booking is confirmed. */
  contact: string | null
  /** The student already left feedback after the meeting. */
  feedbackSent: boolean
}

function bookingQuery(locale: 'kk' | 'ru', includePrivate = true) {
  const kk = locale === 'kk'
  return db()`
    select b.id, b.status::text as status, b.nickname, b.proposed_at as "proposedAt", b.parent_ack_at as "parentAckAt",
           ${includePrivate ? db()`b.time_preference as "timePreference", coalesce(b.proposed_at > now(), false) as "canAcceptProposal",` : db()``}
           b.created_at as "createdAt", b.is_demo as "isDemo",
           o.id as "opportunityId",
           case when ${kk} then coalesce(o.title_kk, o.title_ru) else o.title_ru end as title,
           o.kind::text as kind,
           case when b.time_preference is null then o.starts_at
                when b.status in ('confirmed', 'completed', 'no_show') then b.proposed_at end as "startsAt",
           o.duration_minutes as "durationMinutes",
           o.location_text as "locationText", o.group_format as "groupFormat", o.task_brief as "taskBrief",
           coalesce(g.name, m.first_name) as "hostName",
           coalesce(g.host_first_name, m.first_name) as "hostFirstName",
           coalesce(g.verified_status, m.moderation) = 'verified' as "hostVerified",
           g.complaint_channel as "complaintChannel",
           case when b.status = 'confirmed' then coalesce(m.contact_after_confirm, g.contact_value) end as contact,
           coalesce(b.parent_token_expires_at < now(), true) as "parentExpired",
           exists (select 1 from feedback f where f.booking_id = b.id and f.author = 'student') as "feedbackSent"
    from bookings b
    join opportunities o on o.id = b.opportunity_id
    left join orgs g on g.id = o.org_id
    left join mentors m on m.id = o.mentor_id`
}

/** The student's own booking; someone else's id reads as not found. */
export async function getStudentBooking(sessionId: string, bookingId: string, locale: 'kk' | 'ru'): Promise<BookingView | null> {
  const [row] = await db()<BookingView[]>`${bookingQuery(locale)} where b.id = ${bookingId} and b.session_id = ${sessionId}`
  return row ?? null
}

export async function listStudentBookings(sessionId: string, locale: 'kk' | 'ru'): Promise<BookingView[]> {
  return db()<BookingView[]>`${bookingQuery(locale)} where b.session_id = ${sessionId} order by b.created_at desc`
}

/** Student actions: cancel, or accept a time the host proposed. */
export async function studentAction(sessionId: string, bookingId: string, action: 'cancel' | 'accept_time'): Promise<BookingStatus> {
  return db().begin(async (tx) => {
    const [b] = await tx<{ status: BookingStatus; proposed_at: Date | null }[]>`
      select status::text as status, proposed_at from bookings where id = ${bookingId} and session_id = ${sessionId} for update`
    if (!b) throw new HttpError(404, 'not_found')
    const next = nextStatus(b.status, action, 'student')
    if (!next) throw new HttpError(409, 'invalid_transition')
    if (action === 'accept_time' && !isFutureProposal(b.proposed_at, Date.now())) throw new HttpError(409, 'slot_past')
    await tx`update bookings set status = ${next}, updated_at = now() where id = ${bookingId}`
    return next
  })
}

/** A new parent link; the previous one stops working. */
export async function rotateParentLink(sessionId: string, bookingId: string): Promise<string> {
  const parent = newParentToken()
  const rows = await db()`
    update bookings set parent_token_hash = ${parent.hash}, parent_token_expires_at = ${parent.expires}, updated_at = now()
    where id = ${bookingId} and session_id = ${sessionId}
    returning id`
  if (!rows.length) throw new HttpError(404, 'not_found')
  return parent.token
}

type ParentBooking = Omit<BookingView, 'timePreference' | 'canAcceptProposal'>

/** What a parent sees by the link: no student data except the optional nickname. */
export async function getParentView(token: string, locale: 'kk' | 'ru'): Promise<ParentBooking | 'expired' | null> {
  if (!token || token.length > 100) return null
  const [row] = await db()<(ParentBooking & { parentExpired: boolean })[]>`
    ${bookingQuery(locale, false)} where b.parent_token_hash = ${hashSecret(token)}`
  if (!row) return null
  const { parentExpired, ...view } = row
  return parentExpired ? 'expired' : view
}

/** "I know about it": set once, a second press changes nothing. */
export async function ackParent(token: string): Promise<{ bookingId: string; first: boolean } | 'expired' | null> {
  if (!token || token.length > 100) return null
  const [r] = await db()<{ id: string; expired: boolean; acked: boolean }[]>`
    select id, parent_token_expires_at < now() as expired, parent_ack_at is not null as acked
    from bookings where parent_token_hash = ${hashSecret(token)}`
  if (!r) return null
  if (r.expired) return 'expired'
  // Only the first "I know" changes the row (and tells the host); pressing again is harmless.
  const rows = await db()`
    update bookings set parent_ack_at = now(), updated_at = now()
    where id = ${r.id} and parent_ack_at is null returning id`
  return { bookingId: r.id, first: rows.length > 0 }
}
