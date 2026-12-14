import { describe, expect, it } from 'vitest'
import { buildIcs, canAddToCalendar, escapeText, fold } from '@/lib/booking/ics'

const base = {
  bookingId: '11111111-2222-3333-4444-555555555555',
  title: 'День на заводе, цех №1; экскурсия',
  startsAt: new Date('2026-12-20T05:00:00Z'), // 10:00 in Temirtau
  durationMinutes: 90,
  locationText: 'пр. Республики, 1\n2 этаж',
  description: null,
  now: new Date('2026-12-14T17:00:00Z'),
}

const unfold = (ics: string) => ics.replace(/\r\n /g, '')

describe('buildIcs', () => {
  it('has a stable UID, DTSTART with TZID in local time and a DTEND from the duration', () => {
    const ics = unfold(buildIcs(base))
    expect(ics).toContain('UID:booking-11111111-2222-3333-4444-555555555555@tandau')
    expect(ics).toContain('DTSTART;TZID=Asia/Almaty:20261220T100000')
    expect(ics).toContain('DTEND;TZID=Asia/Almaty:20261220T113000')
    expect(ics).toContain('DTSTAMP:20261214T170000Z')
    expect(ics).toContain('TZID:Asia/Almaty')
  })

  it('reminds a day and two hours before', () => {
    const ics = buildIcs(base)
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2)
    expect(ics).toContain('TRIGGER:-P1D')
    expect(ics).toContain('TRIGGER:-PT2H')
  })

  it('escapes commas, semicolons and line breaks', () => {
    const ics = unfold(buildIcs(base))
    expect(ics).toContain('SUMMARY:День на заводе\\, цех №1\\; экскурсия')
    expect(ics).toContain('LOCATION:пр. Республики\\, 1\\n2 этаж')
    expect(escapeText('a\\b')).toBe('a\\\\b')
  })

  it('uses CRLF and folds long lines at 75 octets without splitting a letter', () => {
    const ics = buildIcs({ ...base, title: 'Ә'.repeat(100) })
    expect(ics.endsWith('\r\n')).toBe(true)
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(unfold(ics)).toContain('SUMMARY:' + 'Ә'.repeat(100))
    expect(fold('short')).toBe('short')
  })

  it('leaves out an empty location instead of inventing one', () => {
    expect(buildIcs({ ...base, locationText: null })).not.toContain('LOCATION')
  })
})

describe('canAddToCalendar', () => {
  it('only a confirmed booking with a start time', () => {
    const at = new Date()
    expect(canAddToCalendar({ status: 'confirmed', startsAt: at })).toBe(true)
    expect(canAddToCalendar({ status: 'confirmed', startsAt: null })).toBe(false)
    for (const status of ['requested', 'time_proposed', 'completed', 'cancelled'])
      expect(canAddToCalendar({ status, startsAt: at })).toBe(false)
  })
})
