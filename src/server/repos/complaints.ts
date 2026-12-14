import 'server-only'
import { db } from '@/server/db'
import { HttpError } from '@/server/http'
import type { ComplaintInput } from '@/lib/validation/booking'

/** Stores a complaint and leaves a trace in the audit log for the team. Returns the target's name for the team alert. */
export async function createComplaint(input: ComplaintInput, sessionId: string | null): Promise<{ id: string; targetTitle: string; isDemo: boolean }> {
  const sql = db()
  const found =
    input.targetType === 'opportunity'
      ? await sql<{ title: string; is_demo: boolean }[]>`select title_ru as title, is_demo from opportunities where id = ${input.targetId}`
      : input.targetType === 'org'
        ? await sql<{ title: string; is_demo: boolean }[]>`select name as title, is_demo from orgs where id = ${input.targetId}`
        : await sql<{ title: string; is_demo: boolean }[]>`select first_name || ', ' || profession_ru as title, is_demo from mentors where id = ${input.targetId}`
  const target = found[0]
  if (!target) throw new HttpError(404, 'not_found')
  const id = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      insert into complaints (target_type, target_id, reason, text, session_id)
      values (${input.targetType}, ${input.targetId}, ${input.reason}, ${input.text ?? null}, ${sessionId})
      returning id`
    await tx`insert into audit_log (actor, action, target, meta)
             values (${sessionId ? 'student' : 'anonymous'}, 'complaint.create', ${row!.id},
                     ${tx.json({ targetType: input.targetType, targetId: input.targetId, reason: input.reason })})`
    return row!.id
  })
  return { id, targetTitle: target.title, isDemo: target.is_demo }
}

export type ComplaintRow = {
  id: string
  createdAt: Date
  reason: 'unsafe' | 'inappropriate' | 'fake' | 'other'
  text: string | null
  status: string
  targetType: 'org' | 'opportunity' | 'mentor'
  targetId: string
  targetTitle: string | null
  isDemo: boolean
}

/** For the team (admin only): newest complaints first, with the name of what they are about. */
export async function listComplaints(limit = 50): Promise<ComplaintRow[]> {
  return db()<ComplaintRow[]>`
    select c.id, c.created_at as "createdAt", c.reason, c.text, c.status, c.target_type as "targetType", c.target_id as "targetId",
           coalesce(o.title_ru, g.name, m.first_name || ', ' || m.profession_ru) as "targetTitle", coalesce(o.is_demo, g.is_demo, m.is_demo, false) as "isDemo"
    from complaints c
    left join opportunities o on c.target_type = 'opportunity' and o.id = c.target_id
    left join orgs g on c.target_type = 'org' and g.id = c.target_id
    left join mentors m on c.target_type = 'mentor' and m.id = c.target_id
    order by c.created_at desc
    limit ${limit}`
}
