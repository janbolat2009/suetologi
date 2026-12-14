/**
 * A calendar file (.ics, RFC 5545) for a confirmed booking. The reminder lives on the
 * student's phone, so we never collect contacts (decision 15). Only invitation data goes
 * in: no nickname, no session, no host contact.
 */

/** Temirtau is UTC+5 all year (Asia/Almaty since 2024, no daylight saving). */
const OFFSET_MS = 5 * 3600 * 1000

export type IcsInput = {
  bookingId: string
  title: string
  startsAt: Date
  durationMinutes: number
  locationText: string | null
  description: string | null
  /** When the file is made; fixed in tests. */
  now?: Date
}

/** Escapes TEXT values: backslash, semicolon, comma and line breaks. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

const pad = (n: number) => String(n).padStart(2, '0')

function stamp(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`
}

/** Local Almaty wall time, for DTSTART;TZID=Asia/Almaty. */
function local(d: Date): string {
  return stamp(new Date(d.getTime() + OFFSET_MS))
}

/** Folds a content line at 75 octets (UTF-8), never inside a character. */
export function fold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  let size = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    const limit = out.length === 0 ? 75 : 74 // continuation lines start with a space
    if (size + n > limit) {
      out.push(cur)
      cur = ''
      size = 0
    }
    cur += ch
    size += n
  }
  out.push(cur)
  return out.join('\r\n ')
}

export function buildIcs(input: IcsInput): string {
  const end = new Date(input.startsAt.getTime() + Math.max(input.durationMinutes, 1) * 60_000)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tandau//Booking//KK-RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Almaty',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0500',
    'TZOFFSETTO:+0500',
    'TZNAME:+05',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:booking-${input.bookingId}@tandau`,
    `DTSTAMP:${stamp(input.now ?? new Date())}Z`,
    `DTSTART;TZID=Asia/Almaty:${local(input.startsAt)}`,
    `DTEND;TZID=Asia/Almaty:${local(end)}`,
    `SUMMARY:${escapeText(input.title)}`,
    ...(input.locationText ? [`LOCATION:${escapeText(input.locationText)}`] : []),
    ...(input.description ? [`DESCRIPTION:${escapeText(input.description)}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P1D',
    `DESCRIPTION:${escapeText(input.title)}`,
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT2H',
    `DESCRIPTION:${escapeText(input.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

/** Only a confirmed booking with a known start gets a calendar file. */
export function canAddToCalendar(b: { status: string; startsAt: Date | null }): b is { status: 'confirmed'; startsAt: Date } {
  return b.status === 'confirmed' && b.startsAt !== null
}
