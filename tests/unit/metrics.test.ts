import { describe, expect, it } from 'vitest'
import { computeMetrics, type MetricsInput } from '@/lib/metrics/metrics'

const now = new Date('2026-12-14T12:00:00Z')
const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 3600 * 1000)
const session = (baselineContacts: number, createdAt = daysAgo(10)) => ({ baselineContacts, createdAt })
type B = MetricsInput['bookings'][number]
const booking = (over: Partial<B>): B => ({ status: 'completed', sessionId: 's1', completedAt: daysAgo(1), orgInvitedAgain: null, ...over })

describe('computeMetrics', () => {
  it('a confirmed booking is not a contact; only completed counts', () => {
    const m = computeMetrics({ sessions: [session(0)], bookings: [booking({ status: 'confirmed', completedAt: null }), booking({})], openOpportunities: 2 }, now)
    expect(m.contactsTotal).toBe(1)
    expect(m.usersWithContact30d).toBe(1)
    expect(m.openOpportunities).toBe(2)
  })

  it('reinvite rate = invited again / completed with host feedback; no feedback stays out of the denominator', () => {
    const m = computeMetrics(
      {
        sessions: [session(0)],
        bookings: [booking({ orgInvitedAgain: true }), booking({ orgInvitedAgain: false }), booking({ orgInvitedAgain: null }), booking({ orgInvitedAgain: true })],
        openOpportunities: 0,
      },
      now,
    )
    expect(m.reinviteRate).toBeCloseTo(2 / 3)
  })

  it('no data → null, not 0', () => {
    const m = computeMetrics({ sessions: [], bookings: [], openOpportunities: 0 }, now)
    expect(m.baselineMedian).toBeNull()
    expect(m.contactsPerUser30d).toBeNull()
    expect(m.reinviteRate).toBeNull()
    expect(m.contactsTotal).toBe(0)
  })

  it('before and after on one yardstick: share of students with at least one contact', () => {
    const m = computeMetrics(
      {
        sessions: [session(0), session(0), session(1), session(3)],
        bookings: [booking({ sessionId: 's1' }), booking({ sessionId: 's1' }), booking({ sessionId: 's2', completedAt: daysAgo(40) })],
        openOpportunities: 0,
      },
      now,
    )
    expect(m.students).toBe(4)
    expect(m.baselineShareWithContact).toBe(0.5)
    // s1 twice in the month counts once; s2's contact is older than 30 days.
    expect(m.shareWithContact30d).toBe(0.25)
  })

  it('no students → both shares are "no data", not 0', () => {
    const m = computeMetrics({ sessions: [], bookings: [], openOpportunities: 0 }, now)
    expect(m.shareWithContact30d).toBeNull()
    expect(m.baselineShareWithContact).toBeNull()
    expect(m.students).toBe(0)
  })

  it('baseline median of [0, 0, 1, 3] is 0.5', () => {
    const m = computeMetrics({ sessions: [0, 0, 1, 3].map((n) => session(n)), bookings: [], openOpportunities: 0 }, now)
    expect(m.baselineMedian).toBe(0.5)
  })

  it('30-day window: an old contact counts in the total but not in the month; per user divides by students', () => {
    const m = computeMetrics(
      {
        sessions: [session(0), session(1)],
        bookings: [booking({ completedAt: daysAgo(45) }), booking({ sessionId: 's2', completedAt: daysAgo(3) })],
        openOpportunities: 0,
      },
      now,
    )
    expect(m.contactsTotal).toBe(2)
    expect(m.usersWithContact30d).toBe(1)
    expect(m.contactsPerUser30d).toBe(0.5)
  })
})
