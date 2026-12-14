import 'server-only'
import { db } from '@/server/db'
import { isOpen, seatsTaken } from '@/server/repos/fragments'
import type { StudentSession } from '@/server/session'
import { HOME_PLACE } from '@/lib/calc/places'
import { invitationUnavailability, nextInvitations, rankRelatedInvitations } from '@/lib/related-invitations'
import { pickLessonInvitations } from '@/lib/lesson'

/**
 * Opportunities a student can actually book now: published, not in the past,
 * hosted by a verified organization or an approved mentor. Test (demo) records
 * are never counted: the home page says these were checked by the team.
 */
export async function countOpenOpportunities(placeId: string): Promise<number> {
  const [row] = await db()<{ n: number }[]>`
    select count(*)::int as n
    from opportunities o
    left join orgs g on g.id = o.org_id
    left join mentors m on m.id = o.mentor_id
    where o.place_id = ${placeId} and not o.is_demo and ${isOpen()}`
  return row?.n ?? 0
}

export type OpportunityCard = {
  id: string
  kind: string
  title: string
  description: string | null
  taskBrief: string | null
  groupReview: boolean
  tags: string[]
  startsAt: Date | null
  durationMinutes: number
  capacity: number
  seatsLeft: number
  locationText: string | null
  groupFormat: string
  minAge: number
  isDemo: boolean
  hostName: string
  hostFirstName: string | null
  hostKind: 'org' | 'mentor'
  complaintChannel: string | null
}

/** Who is looking: test rows only for the team, the jury and test sessions (src/server/viewer.ts). */
export type Visibility = { showDemo: boolean }

function cardQuery(locale: 'kk' | 'ru', { showDemo }: Visibility, includePast = false) {
  const kk = locale === 'kk'
  return db()`
    select o.id, o.kind::text as kind,
           ${includePast ? db()`o.status, o.place_id as "placeId",` : db()``}
           case when ${kk} then coalesce(o.title_kk, o.title_ru) else o.title_ru end as title,
           case when ${kk} then coalesce(o.description_kk, o.description_ru) else o.description_ru end as description,
           o.task_brief as "taskBrief", o.group_review as "groupReview", o.tags, o.starts_at as "startsAt", o.duration_minutes as "durationMinutes",
           o.capacity,
           o.capacity - ${seatsTaken()} as "seatsLeft",
           o.location_text as "locationText", o.group_format as "groupFormat", o.min_age as "minAge", o.is_demo as "isDemo",
           coalesce(g.name, m.first_name) as "hostName",
           coalesce(g.host_first_name, m.first_name) as "hostFirstName",
           case when g.id is not null then 'org' else 'mentor' end as "hostKind",
           g.complaint_channel as "complaintChannel"
    from opportunities o
    left join orgs g on g.id = o.org_id
    left join mentors m on m.id = o.mentor_id
    where coalesce(g.verified_status, m.moderation) = 'verified'
      and (${includePast} or (o.starts_at is null or o.starts_at > now()))
      and (o.status = 'published' or (${includePast} and o.status = 'closed'))
      and (${showDemo} or not o.is_demo)`
}

/** What a student can book now, soonest first; real before test data on the same day. */
export async function listOpenOpportunities(placeId: string, locale: 'kk' | 'ru', visibility: Visibility): Promise<OpportunityCard[]> {
  return db()<OpportunityCard[]>`
    ${cardQuery(locale, visibility)} and o.place_id = ${placeId}
    order by o.starts_at nulls last, o.is_demo`
}

export async function listLessonInvitations(locale: 'kk' | 'ru') {
  const rows = await db()<OpportunityCard[]>`
    ${cardQuery(locale, { showDemo: false })} and o.place_id = ${HOME_PLACE} and g.accepts_teens
      and not g.is_demo and not o.is_demo and o.group_format = 'group' and o.starts_at is not null
    order by o.starts_at, o.id`
  return pickLessonInvitations(rows).map(({ id, title, hostName, startsAt, seatsLeft, minAge }) =>
    ({ id, title, hostName, startsAt, seatsLeft, minAge }))
}

/** One invitation; null if it is not (or no longer) open, or a test one the viewer may not see. */
export async function getOpenOpportunity(id: string, locale: 'kk' | 'ru', visibility: Visibility): Promise<OpportunityCard | null> {
  const [row] = await db()<OpportunityCard[]>`${cardQuery(locale, visibility)} and o.id = ${id}`
  return row ?? null
}

function invitationPreview({ id, title, hostName, startsAt, seatsLeft, isDemo }: OpportunityCard) {
  return { id, title, hostName, startsAt, seatsLeft, isDemo }
}

export async function getInvitationAvailability(id: string, locale: 'kk' | 'ru', visibility: Visibility) {
  const [row] = await db()<(OpportunityCard & { status: string; placeId: string })[]>`
    ${cardQuery(locale, visibility, true)} and o.id = ${id}`
  if (!row) return null
  const { status, placeId, ...invitation } = row
  const reason = invitationUnavailability({ ...invitation, status }, Date.now())
  if (!reason) return { opportunity: invitation, reason: null, alternatives: [] }
  const alternatives = rankRelatedInvitations(await listOpenOpportunities(placeId, locale, visibility), invitation, {
    exclude: new Set([id]),
    includeDemo: invitation.isDemo,
  }).map(invitationPreview)
  return { opportunity: null, reason, alternatives }
}

export async function getNextInvitations(session: StudentSession, locale: 'kk' | 'ru', visibility: Visibility) {
  const [lastMeeting] = await db()<{ tags: string[]; isDemo: boolean }[]>`
    select o.tags, b.is_demo as "isDemo"
    from bookings b join opportunities o on o.id = b.opportunity_id
    where b.session_id = ${session.id} and b.status = 'completed'
    order by b.is_demo, coalesce(b.org_completed_at, b.updated_at) desc, b.id
    limit 1`
  if (!lastMeeting) return { afterMeeting: false, invitations: [] }
  const [candidates, seen] = await Promise.all([
    listOpenOpportunities(session.placeId, locale, visibility),
    db()<{ id: string }[]>`
      select opportunity_id as id from bookings
      where session_id = ${session.id} and status in ('requested', 'time_proposed', 'confirmed', 'completed')`,
  ])
  const invitations = nextInvitations(candidates, lastMeeting, session.interests, new Set(seen.map(({ id }) => id))).map(invitationPreview)
  return { afterMeeting: true, invitations }
}
