import Link from 'next/link'
import { Suspense } from 'react'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { formatSlotTime } from '@/lib/format'
import { getCurrentSession } from '@/server/session'
import { SuggestedInvitations } from '@/components/features/SuggestedInvitations'
import { getNextInvitations } from '@/server/repos/opportunities'
import { listStudentBookings } from '@/server/repos/bookings'
import { LinkButton } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Notice } from '@/components/ui/Notice'
import { Skeleton } from '@/components/ui/Skeleton'
import { NeedSession } from '@/components/features/NeedSession'
import { DeleteMyData } from '@/components/features/FeedbackClient'
import { pageSeesDemo } from '@/server/viewer'

export const metadata = { robots: { index: false } }

export default async function MePage({ searchParams }: PageProps<'/[lang]/me'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-display">{dict.me.title}</h1>
        <p className="text-lg text-muted">{dict.me.lead}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <Me locale={locale} dict={dict} deleted={searchParams.then((q) => q.deleted === '1')} />
      </Suspense>
    </div>
  )
}

async function Me({ locale, dict, deleted }: { locale: 'kk' | 'ru'; dict: Dictionary; deleted: Promise<boolean> }) {
  const session = await getCurrentSession()
  // Right after "delete my data" the page has no session: say it worked instead of asking for answers.
  if (!session && (await deleted))
    return (
      <Notice tone="success">
        {dict.me.deleted} <a className="underline" href={`/${locale}`}>Таңдау</a>
      </Notice>
    )
  if (!session) return <NeedSession locale={locale} dict={dict} />
  const [bookings, next] = await Promise.all([
    listStudentBookings(session.id, locale),
    getNextInvitations(session, locale, { showDemo: await pageSeesDemo(session) }),
  ])
  return (
    <div className="space-y-10">
      {bookings.length ? (
        <ul className="divide-y divide-line border-y border-line" data-testid="my-tries">
          {bookings.map((b) => (
            <li key={b.id} className="space-y-1 py-4">
              <Link href={`/${locale}/b/${b.id}`} className="font-semibold underline underline-offset-2">
                {b.title}
              </Link>
              <p className="text-sm text-muted">
                {dict.booking.status[b.status]}
                {b.proposedAt ?? b.startsAt ? ` · ${formatSlotTime((b.proposedAt ?? b.startsAt)!, locale)}` : ''}
                {b.status === 'completed' ? ` · ${b.feedbackSent ? dict.me.feedbackLeft : dict.me.feedbackAsk}` : ''}
              </p>
              {b.isDemo ? <DataBadge dict={dict} isDemo /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="space-y-3">
          <p>{dict.me.empty}</p>
          <LinkButton href={`/${locale}/opportunities`}>{dict.me.toOpps}</LinkButton>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <LinkButton href={`/${locale}/discover`} data-testid="discover-link">
          {dict.discover.link}
        </LinkButton>
        <LinkButton href={`/${locale}/passport`} variant="secondary" data-testid="passport-link">
          {dict.passport.link}
        </LinkButton>
      </div>
      {next.afterMeeting ? (
        <section aria-labelledby="next-invitations" className="space-y-3" data-testid="next-invitations">
          <h2 id="next-invitations" className="text-title">{dict.me.nextTitle}</h2>
          {next.invitations.length ? (
            <SuggestedInvitations invitations={next.invitations} locale={locale} dict={dict} />
          ) : <p>{dict.me.nextEmpty}</p>}
        </section>
      ) : null}
      <section aria-labelledby="my-data" className="space-y-3">
        <h2 id="my-data" className="text-title">{dict.me.dataTitle}</h2>
        <p>{dict.me.dataText}</p>
        <DeleteMyData locale={locale} t={{ me: dict.me, errors: dict.errors }} />
      </section>
    </div>
  )
}
