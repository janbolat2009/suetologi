import 'server-only'
import { db } from '@/server/db'
import { visibleDemandGroups, type DemandGroup } from '@/lib/opportunity-demand'
import type { DemandInput } from '@/lib/validation/opportunity-demand'

export async function recordOpportunityDemand(input: DemandInput) {
  await db()`
    insert into opportunity_demand (request_id, interest, kind, time_preference)
    values (${input.requestId}, ${input.interest}, ${input.kind}, ${input.timePreference})
    on conflict (request_id) do nothing`
}

export async function listOpportunityDemand() {
  const groups = await db()<DemandGroup[]>`
    select interest, kind, time_preference as "timePreference", count(*)::int as count
    from opportunity_demand where recorded_on >= current_date - 29
    group by interest, kind, time_preference`
  return visibleDemandGroups(groups)
}
