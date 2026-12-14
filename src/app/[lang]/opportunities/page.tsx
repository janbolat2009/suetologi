import Link from 'next/link'
import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { formatSlotTime } from '@/lib/format'
import { listOpenOpportunities } from '@/server/repos/opportunities'
import { listStudentBookings } from '@/server/repos/bookings'
import { getCurrentSession } from '@/server/session'
import { pageSeesDemo } from '@/server/viewer'
import { DemandForm } from '@/components/features/DemandForm'
import { DataBadge } from '@/components/ui/DataBadge'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.opps.title} — ${dict.brand.name}` }
}

export default async function OpportunitiesPage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <h1 className="text-display">{dict.opps.title}</h1>
        <p className="text-lg text-muted">{dict.opps.lead}</p>
      </div>
      <Suspense fallback={null}>
        <MyBookings locale={locale} dict={dict} />
      </Suspense>
      {/* Same height as the skeleton: the footer must not jump when the list (or "no invitations") arrives. */}
      <div className="min-h-64">
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <OpenList locale={locale} dict={dict} />
        </Suspense>
      </div>
    </div>
  )
}

async function MyBookings({ locale, dict }: { locale: 'kk' | 'ru'; dict: Dictionary }) {
  const session = await getCurrentSession()
  if (!session) return null
  const bookings = await listStudentBookings(session.id, locale)
  if (!bookings.length) return null
  return (
    <section aria-labelledby="mine" className="space-y-3" data-offline-private>
      <h2 id="mine" className="text-title">{dict.opps.yours}</h2>
      <ul className="space-y-2">
        {bookings.map((b) => (
          <li key={b.id}>
            <Link href={`/${locale}/b/${b.id}`} className="pressable block rounded-card border-2 border-go bg-go-soft px-4 py-3">
              <span className="block font-semibold">{b.title}</span>
              <span className="text-sm">{dict.booking.status[b.status]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

async function OpenList({ locale, dict }: { locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const opps = await listOpenOpportunities('temirtau', locale, { showDemo: await pageSeesDemo() })
  const hasRealSeats = opps.some((opportunity) => !opportunity.isDemo && opportunity.seatsLeft > 0)
  return (
    <div className="space-y-6">
      {opps.length ? (
        <ul className="divide-y divide-line border-y border-line">
          {opps.map((o, i) => (
            <li key={o.id} className="rise-in" style={{ '--i': i } as React.CSSProperties}>
              <Link href={`/${locale}/o/${o.id}`} className="pressable block space-y-1 py-4" data-testid="opp-link">
                <span className="text-eyebrow text-accent">{dict.kinds[o.kind as keyof Dictionary['kinds']]}</span>
                <span className="block font-display text-lg font-semibold leading-snug">{o.title}</span>
                <span className="block text-sm text-muted">
                  {o.hostName} · {o.startsAt ? formatSlotTime(o.startsAt, locale) : dict.opps.noDate} · {fill(dict.opps.seatsLeft, { n: o.seatsLeft })}
                </span>
                {o.isDemo ? <DataBadge dict={dict} isDemo /> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState testId="opps-empty">
          <p>{dict.opps.empty}</p>
        </EmptyState>
      )}
      {!hasRealSeats ? <DemandForm t={{ demand: dict.demand, kinds: dict.kinds, interests: dict.interests, errors: dict.errors }} /> : null}
    </div>
  )
}
