export type InvitationTopic = { kind?: string; tags: readonly string[] }
type RelatedCandidate = InvitationTopic & { id: string; isDemo: boolean; seatsLeft: number; startsAt: Date | null }

export function rankRelatedInvitations<T extends RelatedCandidate>(
  candidates: T[],
  topic: InvitationTopic,
  { exclude, includeDemo = false }: { exclude: ReadonlySet<string>; includeDemo?: boolean },
): T[] {
  return candidates
    .filter((candidate) => candidate.seatsLeft > 0 && !exclude.has(candidate.id) && (includeDemo || !candidate.isDemo))
    .map((invitation) => ({
      invitation,
      relevance: invitation.tags.filter((tag) => topic.tags.includes(tag)).length * 2
        + Number(topic.kind !== undefined && invitation.kind === topic.kind),
    }))
    .filter(({ relevance }) => relevance > 0)
    .sort((a, b) =>
      Number(a.invitation.isDemo) - Number(b.invitation.isDemo)
      || b.relevance - a.relevance
      || (a.invitation.startsAt?.getTime() ?? Infinity) - (b.invitation.startsAt?.getTime() ?? Infinity)
      || a.invitation.id.localeCompare(b.invitation.id),
    )
    .slice(0, 3)
    .map(({ invitation }) => invitation)
}

export function invitationUnavailability(
  invitation: { status: string; startsAt: Date | null; seatsLeft: number },
  now: number,
): 'closed' | 'past' | 'full' | null {
  if (invitation.status === 'closed') return 'closed'
  if (invitation.startsAt && invitation.startsAt.getTime() <= now) return 'past'
  return invitation.seatsLeft <= 0 ? 'full' : null
}

export function nextInvitations<T extends RelatedCandidate>(
  candidates: T[],
  lastMeeting: InvitationTopic & { isDemo: boolean },
  interests: readonly string[],
  excluded: ReadonlySet<string>,
): T[] {
  const topic = { tags: [...new Set([...lastMeeting.tags, ...interests])] }
  return rankRelatedInvitations(candidates.filter((invitation) => invitation.isDemo === lastMeeting.isDemo), topic, {
    exclude: excluded,
    includeDemo: lastMeeting.isDemo,
  })
}
