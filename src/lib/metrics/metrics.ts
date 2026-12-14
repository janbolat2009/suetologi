import type { BookingStatus } from '@/lib/booking/state'

export type MetricsInput = {
  sessions: { baselineContacts: number; createdAt: Date }[]
  bookings: { status: BookingStatus; sessionId: string; completedAt: Date | null; orgInvitedAgain: boolean | null }[]
  openOpportunities: number
}

export type Metrics = {
  /**
   * The main measure, the same yardstick before and after: share of students (with a questionnaire)
   * who had at least one held contact in the last 30 days.
   */
  shareWithContact30d: number | null
  /** Before Tandau: share of students who answered "1 time" or more for the last year (self-reported, any contact). */
  baselineShareWithContact: number | null
  /** Students with a questionnaire (denominator of the shares). Deleted and purged sessions are gone. */
  students: number
  /** Median of "contacts in the last year" students reported before Tandau. */
  baselineMedian: number | null
  /** Contacts the host confirmed as held ("came"). Only these count. */
  contactsTotal: number
  /** Students with at least one held contact in the last 30 days. */
  usersWithContact30d: number
  /** Held contacts in the last 30 days per student who had a session in that time. */
  contactsPerUser30d: number | null
  /** Of held contacts the host rated, share where they would invite the student again. */
  reinviteRate: number | null
  openOpportunities: number
}

const DAY = 24 * 3600 * 1000

function median(values: number[]): number | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

/**
 * The product metric: real contacts with local opportunities. A booking counts only when the
 * host marked it "came" (status completed); a confirmed booking is a plan, not a contact.
 * No data gives null, never 0.
 */
export function computeMetrics(rows: MetricsInput, now: Date): Metrics {
  const since = now.getTime() - 30 * DAY
  const held = rows.bookings.filter((b) => b.status === 'completed')
  const held30 = held.filter((b) => b.completedAt && b.completedAt.getTime() >= since)
  // Sessions live 180 days; anyone created before now could use Tandau in the window.
  const active30 = rows.sessions.filter((s) => s.createdAt.getTime() <= now.getTime()).length
  const rated = held.filter((b) => b.orgInvitedAgain !== null)
  const students = rows.sessions.length
  const usersWithContact30d = new Set(held30.map((b) => b.sessionId)).size
  return {
    shareWithContact30d: students ? usersWithContact30d / students : null,
    baselineShareWithContact: students ? rows.sessions.filter((s) => s.baselineContacts >= 1).length / students : null,
    students,
    baselineMedian: median(rows.sessions.map((s) => s.baselineContacts)),
    contactsTotal: held.length,
    usersWithContact30d,
    contactsPerUser30d: active30 ? held30.length / active30 : null,
    reinviteRate: rated.length ? rated.filter((b) => b.orgInvitedAgain).length / rated.length : null,
    openOpportunities: rows.openOpportunities,
  }
}
