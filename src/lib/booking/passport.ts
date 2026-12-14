import type { BookingStatus } from '@/lib/booking/state'

type Row = {
  status: BookingStatus
  title: string
  hostName: string
  startsAt: Date | null
  durationMinutes: number
  isDemo: boolean
}

export type PassportEntry = Omit<Row, 'status'>

/**
 * "Passport of tries": only meetings the organization marked as held ("completed").
 * Booked, confirmed or missed meetings never get here. No grades, no skills, no points.
 */
export function passportEntries(rows: Row[]): PassportEntry[] {
  return rows
    .filter((r) => r.status === 'completed')
    .map((r) => ({ title: r.title, hostName: r.hostName, startsAt: r.startsAt, durationMinutes: r.durationMinutes, isDemo: r.isDemo }))
    .sort((a, b) => (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0))
}
