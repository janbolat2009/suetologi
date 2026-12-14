import type { DemandInput } from '@/lib/validation/opportunity-demand'
import { TIME_PREFERENCES } from '@/lib/booking/time-preference'

export const DEMAND_TIMES = ['any', ...TIME_PREFERENCES] as const
export type DemandGroup = Omit<DemandInput, 'requestId'> & { count: number }

export const MIN_DEMAND_GROUP = 3

export function visibleDemandGroups(groups: DemandGroup[]): DemandGroup[] {
  return groups
    .filter((group) => group.count >= MIN_DEMAND_GROUP)
    .sort((a, b) => b.count - a.count || a.interest.localeCompare(b.interest)
      || a.kind.localeCompare(b.kind) || a.timePreference.localeCompare(b.timePreference))
}
