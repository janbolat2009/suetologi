import 'server-only'
import { db } from '@/server/db'
import { seatsTaken } from '@/server/repos/fragments'
import { HttpError } from '@/server/http'
import { assertCanTouch, type Actor } from '@/server/auth'
import { hashSecret, randomToken } from '@/server/crypto'
import { canConfirmOriginalTime, type TimePreference } from '@/lib/booking/time-preference'
import { nextStatus, type BookingStatus } from '@/lib/booking/state'
import { canRepeatOpportunity, templateInterests, type OpportunityTemplate } from '@/lib/repeat-opportunity'
import type { OrgBookingAction, OrgOppCreate } from '@/lib/validation/org'

/** A sign-in link works for 7 days and can be opened on a phone and a laptop. A new one cancels the old. */
const LOGIN_LINK_DAYS = 7

export type OrgCabinet = { id: string; name: string; isDemo: boolean; safeFormats: string[]; telegramLinked: boolean }

/** Team/demo: makes a sign-in link for a verified organization. Returns the token; only its hash is stored. */
export async function createOrgLoginLink(actor: Actor, orgId: string): Promise<string> {
  return db().begin(async (tx) => {
    const [org] = await tx<{ is_demo: boolean; verified_status: string }[]>`
      select is_demo, verified_status::text as verified_status from orgs where id = ${orgId} for update`
    if (!org) throw new HttpError(404, 'not_found')
    assertCanTouch(actor, org)
    if (org.verified_status !== 'verified') throw new HttpError(409, 'org_not_verified')
    const token = randomToken()
    await tx`delete from org_access_tokens where org_id = ${orgId}`
    await tx`
      insert into org_access_tokens (org_id, token_hash, expires_at, created_by)
      values (${orgId}, ${hashSecret(token)}, now() + make_interval(days => ${LOGIN_LINK_DAYS}), ${actor.role})`
    await tx`insert into audit_log (actor, action, target) values (${actor.role}, 'org.login_link', ${`org:${orgId}`})`
    return token
  })
}

/** What a sign-in link points to: the organization, "expired", or null for an unknown link. */
export async function checkOrgLoginToken(token: string): Promise<{ orgId: string; name: string } | 'expired' | null> {
  if (!token || token.length > 100) return null
  const [row] = await db()<{ org_id: string; name: string; expired: boolean }[]>`
    select t.org_id, g.name, (t.expires_at < now() or g.verified_status <> 'verified') as expired
    from org_access_tokens t join orgs g on g.id = t.org_id
    where t.token_hash = ${hashSecret(token)}`
  if (!row) return null
  return row.expired ? 'expired' : { orgId: row.org_id, name: row.name }
}

/** The signed-in organization, only while it stays verified: a blocked one loses access at once. */
export async function getOrgCabinet(orgId: string): Promise<OrgCabinet | null> {
  const [row] = await db()<OrgCabinet[]>`
    select id, name, is_demo as "isDemo", safe_formats::text[] as "safeFormats", telegram_chat_id is not null as "telegramLinked"
    from orgs where id = ${orgId} and verified_status = 'verified'`
  return row ?? null
}

async function requireCabinet(orgId: string): Promise<OrgCabinet> {
  const org = await getOrgCabinet(orgId)
  if (!org) throw new HttpError(403, 'forbidden')
  return org
}

export type OrgBookingRow = {
  id: string
  status: BookingStatus
  nickname: string | null
  gradeBand: string
  answerText: string | null
  proposedAt: Date | null
  timePreference: TimePreference | null
  parentAcked: boolean
  createdAt: Date
  isDemo: boolean
  opportunityId: string
  title: string
  startsAt: Date | null
  durationMinutes: number
  groupFormat: string
  /** The meeting time has come: "came" / "didn't come" can be marked. */
  started: boolean
  /** Host's answer after the meeting: would invite again (null: not answered yet). */
  orgInvitedAgain: boolean | null
}

/** Bookings for this organization only. The host sees a nickname and grade, never anything else about the student. */
export async function listOrgBookings(orgId: string, locale: 'kk' | 'ru'): Promise<OrgBookingRow[]> {
  const kk = locale === 'kk'
  return db()<OrgBookingRow[]>`
    select b.id, b.status::text as status, b.nickname, s.grade_band as "gradeBand", b.answer_text as "answerText",
           b.proposed_at as "proposedAt", b.time_preference as "timePreference", b.parent_ack_at is not null as "parentAcked", b.created_at as "createdAt",
           b.is_demo as "isDemo", o.id as "opportunityId",
           case when ${kk} then coalesce(o.title_kk, o.title_ru) else o.title_ru end as title,
           case when b.time_preference is null then o.starts_at end as "startsAt", o.duration_minutes as "durationMinutes", o.group_format as "groupFormat",
           coalesce(coalesce(b.proposed_at, o.starts_at) <= now(), true) as started,
           (select f.would_invite_again from feedback f where f.booking_id = b.id and f.author = 'org') as "orgInvitedAgain"
    from bookings b
    join opportunities o on o.id = b.opportunity_id
    join student_sessions s on s.id = b.session_id
    where o.org_id = ${orgId}
    order by coalesce(b.proposed_at, o.starts_at) nulls last, b.created_at`
}

/** confirm / decline / propose_time / complete / no_show on this organization's booking; others read as 404. */
export async function orgBookingAction(orgId: string, bookingId: string, input: OrgBookingAction): Promise<BookingStatus> {
  await requireCabinet(orgId)
  return db().begin(async (tx) => {
    const [b] = await tx<{ status: BookingStatus; starts_at: Date | null; proposed_at: Date | null; time_preference: TimePreference | null }[]>`
      select b.status::text as status, o.starts_at, b.proposed_at, b.time_preference
      from bookings b join opportunities o on o.id = b.opportunity_id
      where b.id = ${bookingId} and o.org_id = ${orgId}
      for update of b`
    if (!b) throw new HttpError(404, 'not_found')
    const next = nextStatus(b.status, input.action, 'org')
    if (!next) throw new HttpError(409, 'invalid_transition')
    if (input.action === 'confirm' && !canConfirmOriginalTime(b.time_preference)) throw new HttpError(409, 'time_proposal_required')
    // "Came" / "didn't come" only once the meeting time has started.
    if (input.action === 'complete' || input.action === 'no_show') {
      const at = b.proposed_at ?? b.starts_at
      if (at && at.getTime() > Date.now()) throw new HttpError(409, 'not_started')
    }
    const proposedAt = input.action === 'propose_time' ? new Date(input.proposedAt) : null
    await tx`
      update bookings set status = ${next},
        proposed_at = coalesce(${proposedAt}, proposed_at),
        parent_ack_at = case when ${input.action} = 'propose_time' and time_preference is not null then null else parent_ack_at end,
        org_completed_at = case when ${next} in ('completed', 'no_show') then now() else org_completed_at end,
        updated_at = now()
      where id = ${bookingId}`
    await tx`insert into audit_log (actor, action, target) values (${`org:${orgId}`}, ${`booking.${input.action}`}, ${`booking:${bookingId}`})`
    return next
  })
}

export type OrgOpportunityRow = {
  id: string
  title: string
  kind: string
  status: string
  startsAt: Date | null
  capacity: number
  repeatable: boolean
  taken: number
  isDemo: boolean
}

export async function listOrgOpportunities(orgId: string, locale: 'kk' | 'ru'): Promise<OrgOpportunityRow[]> {
  const kk = locale === 'kk'
  const slots = await db()<(Omit<OrgOpportunityRow, 'repeatable'> & { completed: boolean })[]>`
    select o.id, case when ${kk} then coalesce(o.title_kk, o.title_ru) else o.title_ru end as title,
           o.kind::text as kind, o.status, o.starts_at as "startsAt", o.capacity, o.is_demo as "isDemo",
           exists (select 1 from bookings b where b.opportunity_id = o.id and b.status = 'completed') as completed,
           ${seatsTaken()} as taken
    from opportunities o
    where o.org_id = ${orgId}
    order by o.starts_at desc nulls last`
  const now = Date.now()
  return slots.map(({ completed, ...slot }) => ({ ...slot, repeatable: canRepeatOpportunity({ ...slot, completed }, now) }))
}

export async function getOrgOpportunityTemplate(orgId: string, id: string): Promise<OpportunityTemplate | null> {
  type TemplateRow = OpportunityTemplate & { status: string; startsAt: Date | null; completed: boolean }
  const [row] = await db()<TemplateRow[]>`
    select o.kind, o.title_ru as "titleRu", o.title_kk as "titleKk", o.description_ru as "descriptionRu",
           o.description_kk as "descriptionKk", o.task_brief as "taskBrief", o.group_review as "groupReview", o.tags,
           o.duration_minutes as "durationMinutes", o.location_text as "locationText",
           o.group_format as "groupFormat", o.min_age as "minAge", o.status, o.starts_at as "startsAt",
           exists (select 1 from bookings b where b.opportunity_id = o.id and b.status = 'completed') as completed
    from opportunities o
    join orgs g on g.id = o.org_id
    where o.id = ${id} and g.id = ${orgId} and g.verified_status = 'verified'
      and (cardinality(g.safe_formats) = 0 or o.kind = any(g.safe_formats))`
  if (!row || !canRepeatOpportunity(row, Date.now())) return null
  const { kind, titleRu, titleKk, descriptionRu, descriptionKk, taskBrief, groupReview, tags, durationMinutes, locationText, groupFormat, minAge } = row
  return {
    kind, titleRu, titleKk: titleKk ?? undefined, descriptionRu: descriptionRu ?? undefined,
    descriptionKk: descriptionKk ?? undefined, taskBrief: taskBrief ?? undefined, groupReview, tags: templateInterests(tags),
    durationMinutes, locationText: locationText ?? undefined, groupFormat, minAge,
  }
}

/** A new invitation, published at once: the organization is already verified. Kinds are limited to those agreed on the call. */
export async function createOrgOpportunity(orgId: string, input: OrgOppCreate): Promise<string> {
  const org = await requireCabinet(orgId)
  if (org.safeFormats.length > 0 && !org.safeFormats.includes(input.kind)) throw new HttpError(400, 'kind_not_agreed')
  return db().begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      insert into opportunities (id, place_id, org_id, kind, title_ru, title_kk, description_ru, description_kk, task_brief, group_review,
                                 tags, starts_at, duration_minutes, capacity, location_text, group_format, min_age, status, is_demo)
      select coalesce(${input.publicationId ?? null}::uuid, gen_random_uuid()), g.place_id, g.id, ${input.kind}, ${input.titleRu},
             ${input.titleKk ?? null}, ${input.descriptionRu ?? null}, ${input.descriptionKk ?? null}, ${input.taskBrief ?? null}, ${input.groupReview},
             ${input.tags}, ${input.startsAt}, ${input.durationMinutes}, ${input.capacity}, ${input.locationText ?? null},
             ${input.groupFormat}, ${input.minAge}, 'published', g.is_demo
      from orgs g where g.id = ${orgId} and g.verified_status = 'verified'
        and (cardinality(g.safe_formats) = 0 or ${input.kind}::opp_kind = any(g.safe_formats))
      on conflict (id) do nothing
      returning id`
    if (row) {
      await tx`insert into audit_log (actor, action, target) values (${`org:${orgId}`}, 'opportunity.create', ${`opportunity:${row.id}`})`
      return row.id
    }
    const [saved] = await tx<{ id: string }[]>`
      select id from opportunities where id = ${input.publicationId ?? null} and org_id = ${orgId}`
    if (!saved) throw new HttpError(409, 'invalid_transition')
    return saved.id
  })
}

/**
 * The organization closes its invitation or opens it again. It cannot re-open what the
 * Таңдау moderator closed (for example after a complaint), nor publish a moderator's draft:
 * the latest staff status change in audit_log wins.
 */
export async function setOrgOpportunityStatus(orgId: string, oppId: string, status: 'published' | 'closed'): Promise<void> {
  await requireCabinet(orgId)
  await db().begin(async (tx) => {
    const [cur] = await tx<{ status: string }[]>`
      select status::text as status from opportunities where id = ${oppId} and org_id = ${orgId} for update`
    if (!cur) throw new HttpError(404, 'not_found')
    if (status === 'published' && cur.status !== 'published') {
      if (cur.status === 'draft') throw new HttpError(409, 'invalid_transition')
      const [staff] = await tx<{ status: string | null }[]>`
        select meta->>'status' as status from audit_log
        where action = 'opportunity.status' and target = ${oppId} and actor in ('admin', 'demo')
        order by id desc limit 1`
      if (staff?.status === 'closed') throw new HttpError(409, 'closed_by_moderator')
    }
    await tx`update opportunities set status = ${status} where id = ${oppId}`
  })
}
