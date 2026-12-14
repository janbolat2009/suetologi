import Link from 'next/link'
import { Suspense } from 'react'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { formatSlotTime } from '@/lib/format'
import { canConfirmOriginalTime } from '@/lib/booking/time-preference'
import { nextStatus, type BookingStatus } from '@/lib/booking/state'
import { getOrgId } from '@/server/auth'
import { getOrgCabinet, listOrgBookings, listOrgOpportunities, type OrgBookingRow } from '@/server/repos/org'
import { LinkButton } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataBadge } from '@/components/ui/DataBadge'
import { Notice } from '@/components/ui/Notice'
import { Skeleton } from '@/components/ui/Skeleton'
import { OrgBookingActions, OrgLogout, OrgTelegram, SlotStatusButton } from '@/components/org/OrgClient'
import { botConfigured } from '@/server/telegram'
import { OrgReinvite } from '@/components/features/FeedbackClient'
import { listOrgQuestions } from '@/server/repos/booking-questions'
import { questionText } from '@/lib/booking/questions'

export const metadata = { robots: { index: false } }

export default async function OrgPage({ searchParams }: PageProps<'/[lang]/org'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Cabinet locale={locale} dict={dict} created={searchParams.then((s) => s.created === '1')} />
    </Suspense>
  )
}

const SECTIONS: { key: keyof Dictionary['org']['section']; statuses: BookingStatus[] }[] = [
  { key: 'new', statuses: ['requested'] },
  { key: 'waiting', statuses: ['time_proposed'] },
  { key: 'upcoming', statuses: ['confirmed'] },
  { key: 'past', statuses: ['completed', 'no_show', 'declined', 'cancelled'] },
]

async function Cabinet({ locale, dict, created }: { locale: 'kk' | 'ru'; dict: Dictionary; created: Promise<boolean> }) {
  const orgId = await getOrgId()
  if (!orgId) return <Message title={dict.org.title} text={dict.org.needLogin} />
  const org = await getOrgCabinet(orgId)
  if (!org) return <Message title={dict.org.title} text={dict.org.blocked} />
  const [bookings, slots, justCreated, questions] = await Promise.all([listOrgBookings(orgId, locale), listOrgOpportunities(orgId, locale), created, listOrgQuestions(orgId)])
  const t = { org: dict.org, errors: dict.errors }

  return (
    <div className="space-y-10">
      <header className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent">{dict.org.title}</p>
        <h1 className="text-display" data-testid="org-name">{org.name}</h1>
        {org.isDemo ? <Notice>{dict.org.demoNote}</Notice> : null}
        <div className="flex flex-wrap items-center gap-2">
          <LinkButton href={`/${locale}/org/new`}>{dict.org.newSlot}</LinkButton>
          <LinkButton href={`/${locale}/org/safety`} variant="secondary">
            {dict.org.safetyLink}
          </LinkButton>
          <OrgLogout locale={locale} t={t} />
        </div>
      </header>
      {justCreated ? <Notice tone="success">{dict.org.form.published}</Notice> : null}

      <section className="space-y-6" aria-labelledby="org-requests">
        <h2 id="org-requests" className="text-2xl font-bold">{dict.org.requests}</h2>
        {bookings.length === 0 ? <p className="text-muted">{dict.org.empty}</p> : null}
        {SECTIONS.map(({ key, statuses }) => {
          const rows = bookings.filter((b) => statuses.includes(b.status))
          if (!rows.length) return null
          return (
            <div key={key} className="space-y-3">
              <h3 className="text-lg font-semibold">{dict.org.section[key]}</h3>
              <ul className="space-y-3">
                {rows.map((b) => (
                  <BookingCard key={b.id} b={b} locale={locale} dict={dict} questions={questions[b.id] ?? []} />
                ))}
              </ul>
            </div>
          )
        })}
      </section>

      <section className="space-y-3" aria-labelledby="org-telegram">
        <h2 id="org-telegram" className="text-2xl font-bold">{dict.orgTelegram.title}</h2>
        <OrgTelegram linked={org.telegramLinked} configured={botConfigured()} locale={locale} t={{ orgTelegram: dict.orgTelegram, errors: dict.errors }} />
      </section>

      <section className="space-y-4" aria-labelledby="org-slots">
        <h2 id="org-slots" className="text-2xl font-bold">{dict.org.slots}</h2>
        {slots.length === 0 ? <p className="text-muted">{dict.org.slotsEmpty}</p> : null}
        <ul className="divide-y divide-line border-y border-line">
          {slots.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-4" data-testid="org-slot">
              <div className="space-y-1">
                <p className="font-semibold">
                  {s.status === 'published' ? <Link className="underline underline-offset-2" href={`/${locale}/o/${s.id}`}>{s.title}</Link> : s.title}
                </p>
                {s.status === 'published' ? (
                  <Link className="text-sm underline underline-offset-2" href={`/${locale}/poster?o=${s.id}`}>
                    {dict.org.poster}
                  </Link>
                ) : null}
                <p className="text-sm text-muted">
                  {dict.kinds[s.kind as keyof Dictionary['kinds']]} · {s.startsAt ? formatSlotTime(s.startsAt, locale) : dict.opps.noDate} ·{' '}
                  {fill(dict.org.seats, { taken: s.taken, capacity: s.capacity })} · {dict.org.slotStatus[s.status as keyof Dictionary['org']['slotStatus']]}
                </p>
                {s.isDemo ? <DataBadge dict={dict} isDemo /> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {s.repeatable && (!org.safeFormats.length || org.safeFormats.includes(s.kind)) ? (
                  <LinkButton href={`/${locale}/org/new?repeat=${s.id}`} variant="secondary">{dict.org.repeatSlot}</LinkButton>
                ) : null}
                {s.status !== 'draft' ? <SlotStatusButton id={s.id} status={s.status} t={t} /> : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function BookingCard({ b, locale, dict, questions }: { b: OrgBookingRow; locale: 'kk' | 'ru'; dict: Dictionary; questions: string[] }) {
  const at = b.proposedAt ?? b.startsAt
  const started = b.started
  const who = b.nickname ? fill(dict.org.studentNick, { nickname: b.nickname, grade: b.gradeBand }) : fill(dict.org.student, { grade: b.gradeBand })
  return (
    <li>
      <Card className="space-y-3" data-testid="org-booking" data-status={b.status}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="font-semibold">{b.title}</p>
          {b.isDemo ? <DataBadge dict={dict} isDemo /> : null}
        </div>
        <p>{who}</p>
        {b.status === 'requested' && b.timePreference ? <p>{dict.org.timePreference[b.timePreference]}</p> : null}
        {at ? <p className="text-sm">{fill(dict.org.meetingAt, { time: formatSlotTime(at, locale) })}</p> : null}
        <p className={b.parentAcked ? 'text-sm font-semibold text-stay' : 'text-sm text-muted'} data-testid="org-parent">
          {b.parentAcked ? dict.org.parentYes : dict.org.parentNo}
        </p>
        {questions.length ? (
          <div className="rounded-xl bg-surface-2 p-3 text-sm" data-testid="org-questions">
            <p className="font-semibold">{dict.questions.orgTitle}</p>
            <ol className="list-decimal pl-5">
              {questions.map((id) => questionText(id, locale)).filter(Boolean).map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ol>
          </div>
        ) : null}
        {b.answerText ? (
          <div className="rounded-xl bg-surface-2 p-3 text-sm">
            <p className="font-semibold">{dict.org.answer}</p>
            <p className="whitespace-pre-line">{b.answerText}</p>
          </div>
        ) : null}
        {b.status !== 'requested' && b.status !== 'time_proposed' && b.status !== 'confirmed' ? (
          <p className="text-sm text-muted">{dict.booking.status[b.status]}</p>
        ) : null}
        {b.status === 'confirmed' && started ? <p className="text-sm text-muted">{dict.org.completeHint}</p> : null}
        {b.status === 'confirmed' && !started && at ? (
          <p className="text-sm text-muted" data-testid="org-complete-after">{fill(dict.org.completeAfter, { time: formatSlotTime(at, locale) })}</p>
        ) : null}
        <OrgBookingActions
          bookingId={b.id}
          can={{
            confirm: nextStatus(b.status, 'confirm', 'org') !== null && canConfirmOriginalTime(b.timePreference),
            decline: nextStatus(b.status, 'decline', 'org') !== null,
            propose: nextStatus(b.status, 'propose_time', 'org') !== null,
            complete: nextStatus(b.status, 'complete', 'org') !== null && started,
            noShow: nextStatus(b.status, 'no_show', 'org') !== null && started,
          }}
          t={{ org: dict.org, errors: dict.errors }}
        />
        {b.status === 'completed' ? <OrgReinvite bookingId={b.id} answer={b.orgInvitedAgain} t={{ orgFeedback: dict.orgFeedback, errors: dict.errors }} /> : null}
      </Card>
    </li>
  )
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="space-y-4">
      <h1 className="text-display">{title}</h1>
      <p className="text-lg">{text}</p>
    </div>
  )
}
