import 'server-only'
import { db } from '@/server/db'
import { HttpError } from '@/server/http'
import { assertCanTouch, type Actor } from '@/server/auth'
import type { OppCreate, OrgCreate, OrgPatch } from '@/lib/validation/admin'

const ACTIVE_PLACE = 'temirtau'

export type AdminOrg = {
  id: string
  name: string
  kind: string
  tags: string[]
  verified_status: 'pending' | 'verified' | 'blocked'
  lat: number | null
  lng: number | null
  verified_by: string | null
  verified_at: Date | null
  verification_note: string | null
  host_first_name: string | null
  contact_channel: string | null
  contact_value: string | null
  source: string
  is_demo: boolean
  created_at: Date
  opportunities: number
}

/** The demo role sees only test organizations: real ones hold employers' contacts. */
export async function listOrgs(actor: Actor): Promise<AdminOrg[]> {
  const demoOnly = actor.role === 'demo'
  return db()<AdminOrg[]>`
    select g.id, g.name, g.kind, g.tags, g.verified_status, g.verified_by, g.verified_at, g.verification_note,
           g.host_first_name, g.contact_channel, g.contact_value, g.source, g.is_demo, g.created_at, g.lat, g.lng,
           (select count(*)::int from opportunities o where o.org_id = g.id) as opportunities
    from orgs g
    where g.place_id = ${ACTIVE_PLACE} and (${!demoOnly} or g.is_demo)
    order by g.is_demo, g.verified_status, g.created_at desc`
}

export async function createOrg(actor: Actor, input: OrgCreate): Promise<{ id: string }> {
  // Whatever the body says, the demo role only ever creates test data.
  const isDemo = actor.role === 'demo' ? true : (input.isDemo ?? false)
  const [row] = await db()<{ id: string }[]>`
    insert into orgs (place_id, name, kind, description_ru, description_kk, address_text, lat, lng, tags, safe_formats, accepts_teens,
                      host_first_name, contact_channel, contact_value, complaint_channel, source, source_note, is_demo)
    values (${ACTIVE_PLACE}, ${input.name}, ${input.kind}, ${input.descriptionRu ?? null}, ${input.descriptionKk ?? null},
            ${input.addressText ?? null}, ${input.lat ?? null}, ${input.lng ?? null}, ${input.tags}, ${input.safeFormats}::opp_kind[], ${input.acceptsTeens},
            ${input.hostFirstName ?? null}, ${input.contactChannel ?? null}, ${input.contactValue ?? null},
            ${input.complaintChannel ?? null}, ${input.source}, ${input.sourceNote ?? null}, ${isDemo})
    returning id`
  await audit(actor, 'org.create', row!.id, { isDemo })
  return row!
}

async function orgForUpdate(id: string): Promise<{ is_demo: boolean }> {
  const [row] = await db()<{ is_demo: boolean }[]>`select is_demo from orgs where id = ${id}`
  if (!row) throw new HttpError(404, 'not_found')
  return row
}

const COLUMN: Record<Exclude<keyof OrgPatch, 'verifiedStatus'>, string> = {
  name: 'name',
  kind: 'kind',
  descriptionRu: 'description_ru',
  descriptionKk: 'description_kk',
  addressText: 'address_text',
  lat: 'lat',
  lng: 'lng',
  tags: 'tags',
  safeFormats: 'safe_formats',
  acceptsTeens: 'accepts_teens',
  hostFirstName: 'host_first_name',
  contactChannel: 'contact_channel',
  contactValue: 'contact_value',
  complaintChannel: 'complaint_channel',
  source: 'source',
  sourceNote: 'source_note',
  verificationNote: 'verification_note',
}

export async function updateOrg(actor: Actor, id: string, patch: OrgPatch): Promise<void> {
  assertCanTouch(actor, await orgForUpdate(id))
  const values: Record<string, unknown> = {}
  for (const [key, column] of Object.entries(COLUMN)) {
    const value = patch[key as keyof OrgPatch]
    if (value !== undefined) values[column] = value
  }
  const sql = db()
  await sql.begin(async (tx) => {
    if (Object.keys(values).length) {
      if (values.safe_formats) {
        await tx`update orgs set safe_formats = ${values.safe_formats as string[]}::opp_kind[] where id = ${id}`
        delete values.safe_formats
      }
      if (Object.keys(values).length) await tx`update orgs set ${tx(values)}, updated_at = now() where id = ${id}`
    }
    if (patch.verifiedStatus) {
      await tx`
        update orgs set verified_status = ${patch.verifiedStatus}, verified_by = ${actor.role}, verified_at = now(), updated_at = now()
        where id = ${id}`
    }
  })
  await audit(actor, 'org.update', id, { fields: Object.keys(patch) })
}

export async function createOpportunity(actor: Actor, input: OppCreate): Promise<{ id: string }> {
  const org = await orgForUpdate(input.orgId)
  assertCanTouch(actor, org)
  const [row] = await db()<{ id: string }[]>`
    insert into opportunities (place_id, org_id, kind, title_ru, title_kk, description_ru, description_kk, task_brief, tags,
                               starts_at, duration_minutes, capacity, location_text, group_format, min_age, is_demo)
    values (${ACTIVE_PLACE}, ${input.orgId}, ${input.kind}, ${input.titleRu}, ${input.titleKk ?? null},
            ${input.descriptionRu ?? null}, ${input.descriptionKk ?? null}, ${input.taskBrief ?? null}, ${input.tags},
            ${input.startsAt ?? null}, ${input.durationMinutes}, ${input.capacity}, ${input.locationText ?? null},
            ${input.groupFormat}, ${input.minAge}, ${org.is_demo})
    returning id`
  await audit(actor, 'opportunity.create', row!.id, { orgId: input.orgId })
  return row!
}

export async function setOpportunityStatus(actor: Actor, id: string, status: 'draft' | 'published' | 'closed') {
  const [row] = await db()<{ is_demo: boolean }[]>`select is_demo from opportunities where id = ${id}`
  if (!row) throw new HttpError(404, 'not_found')
  assertCanTouch(actor, row)
  await db()`update opportunities set status = ${status} where id = ${id}`
  await audit(actor, 'opportunity.status', id, { status })
}

export type AdminOpportunity = {
  id: string
  org_id: string
  org_name: string
  kind: string
  title_ru: string
  starts_at: Date | null
  capacity: number
  status: string
  is_demo: boolean
}

export async function listOpportunities(actor: Actor): Promise<AdminOpportunity[]> {
  const demoOnly = actor.role === 'demo'
  return db()<AdminOpportunity[]>`
    select o.id, o.org_id, g.name as org_name, o.kind, o.title_ru, o.starts_at, o.capacity, o.status, o.is_demo
    from opportunities o join orgs g on g.id = o.org_id
    where o.place_id = ${ACTIVE_PLACE} and (${!demoOnly} or o.is_demo)
    order by o.created_at desc
    limit 200`
}

/** "Organization + invitation in 60 seconds" for the jury: everything is test data. */
export async function quickDemo(actor: Actor): Promise<{ orgId: string; opportunityId: string }> {
  return db().begin(async (tx) => {
    const [org] = await tx<{ id: string }[]>`
      insert into orgs (place_id, name, kind, description_ru, description_kk, tags, safe_formats, host_first_name,
                        contact_value, complaint_channel, verified_status, verified_by, verified_at, source, is_demo, lat, lng)
      values (${ACTIVE_PLACE}, 'Демо: фотостудия', 'business',
              'Тестовая организация, созданная кнопкой «Быстрое демо».', '«Жылдам демо» батырмасымен жасалған сынақ ұйымы.',
              '{creative,business}', '{job_shadow}'::opp_kind[], 'Демо', 'тестовый контакт — в настоящей организации здесь будет её рабочий телефон', 'через модератора Таңдау',
              'verified', ${actor.role}, now(), 'быстрое демо', true, 50.0545, 72.9646)
      returning id`
    const [opp] = await tx<{ id: string }[]>`
      insert into opportunities (place_id, org_id, kind, title_ru, title_kk, description_ru, description_kk, tags,
                                 starts_at, duration_minutes, capacity, location_text, group_format, is_demo)
      values (${ACTIVE_PLACE}, ${org!.id}, 'job_shadow', 'Съёмка с фотографом', 'Фотографпен бірге түсірілім',
              'Поможешь на фотосессии и узнаешь, как фотограф находит заказчиков.',
              'Фотосессияға көмектесіп, фотограф тапсырыс берушіні қалай табатынын білесің.',
              '{creative,business}', null, 120, 2,
              'Темиртау (тестовый адрес)', 'group', true)
      returning id`
    return { orgId: org!.id, opportunityId: opp!.id }
  })
}

export async function resetDemo(actor: Actor): Promise<Record<string, number>> {
  const [row] = await db()<{ deleted: Record<string, number> }[]>`select reset_demo() as deleted`
  await audit(actor, 'demo.reset', null, row!.deleted)
  return row!.deleted
}

async function audit(actor: Actor, action: string, target: string | null, meta: Record<string, unknown>) {
  await db()`insert into audit_log (actor, action, target, meta) values (${actor.role}, ${action}, ${target}, ${db().json(meta as never)})`
}
