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
import { EmptyState } from '@/components/ui/EmptyState'
import { Pass } from '@/components/ui/Pass'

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
        <ul className="space-y-4" data-testid="my-tries">
          {bookings.map((b, i) => (
            // A collection of passes: each try is a small pass; the whole pass opens the booking.
            <li key={b.id} className="rise-in" style={{ '--i': i } as React.CSSProperties}>
              <Pass
                className="pressable"
                punched={b.status === 'confirmed' || b.status === 'completed' ? 'mark' : false}
                stub={
                  <div className="space-y-1">
                    <p className="text-sm text-muted">
                      {dict.booking.status[b.status]}
                      {b.proposedAt ?? b.startsAt ? ` · ${formatSlotTime((b.proposedAt ?? b.startsAt)!, locale)}` : ''}
                      {b.status === 'completed' ? ` · ${b.feedbackSent ? dict.me.feedbackLeft : dict.me.feedbackAsk}` : ''}
                    </p>
                    {b.isDemo ? <DataBadge dict={dict} isDemo /> : null}
                  </div>
                }
              >
                <Link href={`/${locale}/b/${b.id}`} className="font-display text-lg font-semibold leading-snug underline-offset-4 after:absolute after:inset-0 after:rounded-[var(--radius-card)] after:content-[''] hover:underline">
                  {b.title}
                </Link>
              </Pass>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState action={<LinkButton href={`/${locale}/opportunities`}>{dict.me.toOpps}</LinkButton>}>
          <p>{dict.me.empty}</p>
        </EmptyState>
      )}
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
