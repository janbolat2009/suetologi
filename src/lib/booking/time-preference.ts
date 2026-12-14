export const TIME_PREFERENCES = ['after_school', 'weekend'] as const
export type TimePreference = (typeof TIME_PREFERENCES)[number]

export function canConfirmOriginalTime(timePreference: TimePreference | null): boolean {
  return timePreference === null
}

export function isFutureProposal(proposedAt: Date | null, now: number): boolean {
  return proposedAt !== null && proposedAt.getTime() > now
}
