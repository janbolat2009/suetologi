import { INTERESTS, type Interest } from '@/lib/catalog/interests'
import type { OrgOppCreate } from '@/lib/validation/org'

type CopyableOpportunity = { status: string; startsAt: Date | null; completed: boolean }

export function canRepeatOpportunity(slot: CopyableOpportunity, now: number): boolean {
  return slot.status !== 'draft' && (slot.completed || (slot.startsAt !== null && slot.startsAt.getTime() <= now))
}

export type OpportunityTemplate = Pick<OrgOppCreate,
  'kind' | 'titleRu' | 'titleKk' | 'descriptionRu' | 'descriptionKk' | 'taskBrief' | 'tags' | 'groupReview' |
  'durationMinutes' | 'locationText' | 'groupFormat' | 'minAge'
>

export function templateInterests(tags: string[]): Interest[] {
  return INTERESTS.filter((interest) => tags.includes(interest)).slice(0, 3)
}
