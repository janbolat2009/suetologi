import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { formatSlotTime } from '@/lib/format'
import { buttonClass } from '@/components/ui/Button'

type Props = {
  bookingId: string
  title: string
  startsAt: Date
  locationText: string | null
  taskBrief: string | null
  hostFirstName: string | null
  dict: Dictionary
  locale: 'kk' | 'ru'
}

/**
 * "Add to calendar" and a short checklist for a confirmed booking. The checklist shows only
 * what the invitation already says: a missing field is skipped, never made up.
 */
export function CalendarChecklist({ bookingId, title, startsAt, locationText, taskBrief, hostFirstName, dict, locale }: Props) {
  const t = dict.calendar
  const items = [
    fill(t.time, { time: formatSlotTime(startsAt, locale) }),
    locationText ? fill(t.where, { place: locationText }) : null,
    taskBrief ? fill(t.task, { task: taskBrief }) : null,
    hostFirstName ? fill(t.say, { title, host: hostFirstName }) : fill(t.sayNoHost, { title }),
  ].filter((x): x is string => x !== null)
  return (
    <section aria-labelledby="calendar" className="space-y-3" data-testid="calendar-checklist">
      <a
        href={`/api/bookings/${bookingId}/ics`}
        download
        data-testid="add-to-calendar"
        className={buttonClass()}
      >
        {t.add}
      </a>
      <p className="text-sm text-muted">{t.hint}</p>
      <h2 id="calendar" className="text-title">
        {t.checklistTitle}
      </h2>
      <ul className="list-disc space-y-1 pl-5">
        {items.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </section>
  )
}
