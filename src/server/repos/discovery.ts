import 'server-only'
import { db } from '@/server/db'

/** Organizations where this student had a meeting the organization marked as held. */
export async function listOpenedOrgIds(sessionId: string): Promise<string[]> {
  const rows = await db()<{ id: string }[]>`
    select distinct o.org_id as id
    from bookings b join opportunities o on o.id = b.opportunity_id
    where b.session_id = ${sessionId} and b.status = 'completed' and o.org_id is not null`
  return rows.map((r) => r.id)
}
