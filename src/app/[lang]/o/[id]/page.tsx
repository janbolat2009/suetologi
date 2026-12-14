import { Suspense } from 'react'
import { connection } from 'next/server'
import { opportunityId } from '@/lib/validation/opportunity'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { getInvitationAvailability } from '@/server/repos/opportunities'
import { getCurrentSession } from '@/server/session'
import { pageSeesDemo } from '@/server/viewer'
import { LinkButton } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Pass } from '@/components/ui/Pass'
import { Skeleton } from '@/components/ui/Skeleton'
import { NeedSession } from '@/components/features/NeedSession'
import { SuggestedInvitations } from '@/components/features/SuggestedInvitations'
import { OpportunityFacts } from '@/components/features/OpportunityFacts'
import { BookForm, ComplaintForm } from '@/components/features/BookingClient'
import { EmptyState } from '@/components/ui/EmptyState'

export default async function OpportunityPage({ params }: PageProps<'/[lang]/o/[id]'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Opportunity id={params.then((p) => p.id)} locale={locale} dict={dict} />
    </Suspense>
  )
}

async function Opportunity({ id, locale, dict }: { id: Promise<string>; locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const oppId = opportunityId(await id)
  const view = oppId ? await getInvitationAvailability(oppId, locale, { showDemo: await pageSeesDemo() }) : null
  const opp = view?.opportunity
  if (!opp)
    return (
      <div className="space-y-6">
        <EmptyState
          title={view?.reason ? dict.opp.unavailableReason[view.reason] : dict.opp.notOpen}
          action={view?.alternatives.length ? null : <LinkButton href={`/${locale}/opportunities`}>{dict.booking.back}</LinkButton>}
        >
          {!view?.alternatives.length && view?.reason ? <p>{dict.opp.noAlternatives}</p> : null}
        </EmptyState>
        {view?.alternatives.length ? (
          <section className="space-y-2" data-testid="invitation-alternatives">
            <h2 className="text-title">{dict.opp.alternatives}</h2>
            <SuggestedInvitations invitations={view.alternatives} locale={locale} dict={dict} />
            <LinkButton href={`/${locale}/opportunities`} variant="secondary">
              {dict.booking.back}
            </LinkButton>
          </section>
        ) : null}
      </div>
    )
  const session = await getCurrentSession()
  return (
    <div className="space-y-8">
      <Pass
        className="rise-in"
        stub={<p className="font-semibold">{fill(dict.opps.seatsLeft, { n: opp.seatsLeft })}</p>}
      >
        <div className="space-y-4">
          <p className="text-eyebrow text-accent">{dict.kinds[opp.kind as keyof Dictionary['kinds']]}</p>
          <h1 className="text-display">{opp.title}</h1>
          {opp.isDemo ? <DataBadge dict={dict} isDemo /> : null}
          {opp.description ? <p className="text-lg">{opp.description}</p> : null}
          <OpportunityFacts f={opp} dict={dict} locale={locale} />
        </div>
      </Pass>

      {opp.taskBrief ? (
        <section className="space-y-2">
          <h2 className="text-title">{opp.groupReview ? dict.opp.taskWithReview : dict.opp.task}</h2>
          {opp.groupReview ? <p>{dict.opp.taskWithReviewHint}</p> : null}
          <p>{opp.taskBrief}</p>
        </section>
      ) : null}

      <section aria-labelledby="book" className="space-y-4">
        <h2 id="book" className="sr-only">{dict.opp.book}</h2>
        {session ? (
          <BookForm opportunityId={opp.id} title={opp.title} canRequestTime={opp.hostKind === 'org'} locale={locale} t={{ opp: dict.opp, errors: dict.errors, offline: dict.offline }} />
        ) : (
          <NeedSession locale={locale} dict={dict} invitation={opp.id} />
        )}
      </section>

      <section aria-labelledby="safety" className="space-y-3 border-l-4 border-stay pl-4">
        <h2 id="safety" className="text-title">{dict.opp.safetyTitle}</h2>
        <ul className="list-disc space-y-1 pl-5">
          {dict.opp.safety.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {opp.complaintChannel ? <p className="text-sm text-muted">{fill(dict.opp.complaintChannel, { channel: opp.complaintChannel })}</p> : null}
      </section>

      <ComplaintForm targetType="opportunity" targetId={opp.id} t={{ complaint: dict.complaint, errors: dict.errors }} />
    </div>
  )
}
