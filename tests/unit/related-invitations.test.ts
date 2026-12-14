import { expect, it } from 'vitest'
import { invitationUnavailability, nextInvitations, rankRelatedInvitations } from '@/lib/related-invitations'

it('distinguishes a closed, past, full, and available invitation', () => {
  const now = Date.UTC(2026, 11, 13)
  const slot = { status: 'published', seatsLeft: 1, startsAt: new Date(now + 1) }
  expect(invitationUnavailability(slot, now)).toBeNull()
  expect(invitationUnavailability({ ...slot, status: 'closed' }, now)).toBe('closed')
  expect(invitationUnavailability({ ...slot, startsAt: new Date(now) }, now)).toBe('past')
  expect(invitationUnavailability({ ...slot, seatsLeft: 0 }, now)).toBe('full')
})

it('ranks by shared interests before format, filters full and seen visits, and keeps demo separate', () => {
  const slot = { id: 'it', tags: ['it'], kind: 'job_shadow', seatsLeft: 1, isDemo: false, startsAt: null }
  const ranked = rankRelatedInvitations([
    { ...slot, id: 'phone', kind: 'mentor_call' }, { ...slot, id: 'same-kind', tags: ['law'] },
    { ...slot, id: 'demo', isDemo: true }, { ...slot, id: 'full', seatsLeft: 0 }, slot,
  ], slot, { exclude: new Set(['it']) })
  expect(ranked.map(({ id }) => id)).toEqual(['phone', 'same-kind'])
})

it('a follow-up uses interests and the last meeting while keeping real and test data separate', () => {
  const open = { id: 'different', tags: ['engineering'], seatsLeft: 2, startsAt: null, isDemo: false }
  const booked = { ...open, id: 'booked', tags: ['it'] }
  const demo = { ...open, id: 'demo', isDemo: true }
  const visits = [open, booked, demo]
  expect(nextInvitations(visits, { tags: ['it'], isDemo: false }, ['engineering'], new Set(['booked']))).toEqual([open])
  expect(nextInvitations(visits, { tags: ['it'], isDemo: true }, ['engineering'], new Set())).toEqual([demo])
})
