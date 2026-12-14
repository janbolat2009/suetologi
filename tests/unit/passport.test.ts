import { describe, expect, it } from 'vitest'
import { passportEntries } from '@/lib/booking/passport'
import { BOOKING_STATUSES } from '@/lib/booking/state'

const row = (status: (typeof BOOKING_STATUSES)[number], day: number) => ({
  status,
  title: `t-${status}-${day}`,
  hostName: 'Орг',
  startsAt: new Date(Date.UTC(2026, 11, day, 5)),
  durationMinutes: 60,
  isDemo: false,
})

describe('passportEntries', () => {
  it('keeps only meetings the organization marked as held', () => {
    const rows = BOOKING_STATUSES.map((s, i) => row(s, i + 1))
    const out = passportEntries(rows)
    expect(out).toHaveLength(1)
    expect(out[0]!.title).toBe('t-completed-6')
    expect(out[0]).not.toHaveProperty('status')
  })

  it('a booked ("requested") or confirmed meeting does not get in', () => {
    expect(passportEntries([row('requested', 1), row('confirmed', 2), row('no_show', 3)])).toEqual([])
  })

  it('oldest first; empty input gives an empty passport', () => {
    expect(passportEntries([row('completed', 9), row('completed', 2)]).map((e) => e.title)).toEqual(['t-completed-2', 't-completed-9'])
    expect(passportEntries([])).toEqual([])
  })
})
