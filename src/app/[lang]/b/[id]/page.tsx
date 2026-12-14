import { Suspense } from 'react'
import { z } from 'zod'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { formatSlotTime } from '@/lib/format'
import { nextStatus } from '@/lib/booking/state'
import { getStudentBooking } from '@/server/repos/bookings'
import { getCurrentSession } from '@/server/session'
import { LinkButton } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Notice } from '@/components/ui/Notice'
import { Pass } from '@/components/ui/Pass'
import { Skeleton } from '@/components/ui/Skeleton'
import { NeedSession } from '@/components/features/NeedSession'
import { OpportunityFacts } from '@/components/features/OpportunityFacts'
import { BookingActions, ParentLink } from '@/components/features/BookingClient'
import { StudentFeedbackForm } from '@/components/features/FeedbackClient'
import { CalendarChecklist } from '@/components/features/CalendarChecklist'
import { canAddToCalendar } from '@/lib/booking/ics'
import { QuestionPicker } from '@/components/features/QuestionPicker'
import { questionText } from '@/lib/booking/questions'
import { getStudentQuestions } from '@/server/repos/booking-questions'

export const metadata = { robots: { index: false } }

export default async function BookingPage({ params }: PageProps<'/[lang]/b/[id]'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Booking id={params.then((p) => p.id)} locale={locale} dict={dict} />
    </Suspense>
  )
}

async function Booking({ id, locale, dict }: { id: Promise<string>; locale: 'kk' | 'ru'; dict: Dictionary }) {
  const session = await getCurrentSession()
  if (!session) return <NeedSession locale={locale} dict={dict} />
  const bookingId = await id
  const b = z.uuid().safeParse(bookingId).success ? await getStudentBooking(session.id, bookingId, locale) : null
  if (!b)
    return (
      <div className="space-y-4">
        <p className="text-lg font-semibold">{dict.errors.not_found}</p>
        <LinkButton href={`/${locale}/opportunities`}>{dict.booking.back}</LinkButton>
      </div>
    )
  const active = b.status === 'requested' || b.status === 'time_proposed' || b.status === 'confirmed'
  const q = await getStudentQuestions(session.id, b.id)
  const t = { booking: dict.booking, errors: dict.errors }
  return (
    <div className="space-y-8">
      <h1 className="text-display">{dict.booking.title}</h1>
      <Pass
        stub={
          <div className="space-y-3">
            <p className="font-semibold" data-testid="booking-status" data-status={b.status}>
              {dict.booking.status[b.status]}
            </p>
            {b.status === 'requested' && b.timePreference ? <p>{dict.booking.awaitTime}</p> : null}
            {b.status === 'time_proposed' && !b.canAcceptProposal ? <p>{dict.errors.slot_past}</p> : null}
            {active && b.proposedAt ? <p>{fill(dict.booking.proposed, { time: formatSlotTime(b.proposedAt, locale) })}</p> : null}
            {b.contact ? <p>{fill(dict.booking.contact, { contact: b.contact })}</p> : null}
            <BookingActions
              bookingId={b.id}
              canCancel={nextStatus(b.status, 'cancel', 'student') !== null}
              canAccept={nextStatus(b.status, 'accept_time', 'student') !== null && b.canAcceptProposal}
              t={t}
            />
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-eyebrow text-accent">{dict.kinds[b.kind as keyof Dictionary['kinds']]}</p>
          <p className="font-display text-2xl font-bold leading-tight">{b.title}</p>
          {b.isDemo ? <DataBadge dict={dict} isDemo /> : null}
          <OpportunityFacts f={b} dict={dict} locale={locale} />
        </div>
      </Pass>

      {q && (active || q.picked.length) ? (
        <QuestionPicker
          bookingId={b.id}
          options={q.options.flatMap((id) => {
            const text = questionText(id, locale)
            return text ? [{ id, text }] : []
          })}
          picked={q.picked}
          editable={active}
          t={{ questions: dict.questions, errors: dict.errors }}
        />
      ) : null}

      {canAddToCalendar(b) ? (
        <CalendarChecklist
          bookingId={b.id}
          title={b.title}
          startsAt={b.startsAt}
          locationText={b.locationText}
          taskBrief={b.taskBrief}
          hostFirstName={b.hostFirstName}
          dict={dict}
          locale={locale}
        />
      ) : null}

      {active ? (
        <section aria-labelledby="parent" className="space-y-3">
          <h2 id="parent" className="text-title">{dict.booking.parentTitle}</h2>
          {b.parentAckAt ? <Notice tone="success">{dict.booking.parentAcked}</Notice> : <p className="text-muted">{dict.booking.parentNotYet}</p>}
          <p>{dict.booking.parentText}</p>
          <ParentLink bookingId={b.id} t={t} />
        </section>
      ) : null}

      {b.status === 'completed' ? (
        b.feedbackSent ? (
          <Notice tone="success">{dict.feedback.sent}</Notice>
        ) : (
          <StudentFeedbackForm bookingId={b.id} t={{ feedback: dict.feedback, errors: dict.errors }} />
        )
      ) : null}

      <div className="flex flex-wrap gap-2">
        <LinkButton href={`/${locale}/opportunities`} variant="secondary">
          {dict.booking.back}
        </LinkButton>
        <LinkButton href={`/${locale}/me`} variant="ghost">
          {dict.me.title}
        </LinkButton>
      </div>
    </div>
  )
}
