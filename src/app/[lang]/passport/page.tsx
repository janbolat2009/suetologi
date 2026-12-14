import { Suspense } from 'react'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { formatDuration, formatSlotTime } from '@/lib/format'
import { passportEntries } from '@/lib/booking/passport'
import { listStudentBookings } from '@/server/repos/bookings'
import { getCurrentSession } from '@/server/session'
import { LinkButton } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Skeleton } from '@/components/ui/Skeleton'
import { NeedSession } from '@/components/features/NeedSession'
import { PrintButton } from '@/components/features/PrintButton'
import '@/components/features/passport-print.css'

export const metadata = { robots: { index: false } }

export default async function PassportPage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-6">
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <Passport locale={locale} dict={dict} />
      </Suspense>
    </div>
  )
}

async function Passport({ locale, dict }: { locale: 'kk' | 'ru'; dict: Dictionary }) {
  const session = await getCurrentSession()
  if (!session) return <NeedSession locale={locale} dict={dict} />
  const t = dict.passport
  const rows = await listStudentBookings(session.id, locale)
  const entries = passportEntries(rows)
  const nickname = rows.find((r) => r.nickname)?.nickname ?? null
  return (
    <div className="space-y-6" data-print="sheet" data-testid="passport">
      <header className="space-y-2" data-print="keep">
        <h1 className="text-display">{t.title}</h1>
        {nickname ? <p className="text-lg font-semibold">{fill(t.owner, { nickname })}</p> : null}
        <p className="text-muted">{t.lead}</p>
      </header>
      {entries.length === 0 ? (
        <div className="space-y-4" data-testid="passport-empty">
          <p>{t.empty}</p>
          <LinkButton href={`/${locale}/opportunities`}>{dict.me.toOpps}</LinkButton>
        </div>
      ) : (
        <>
          <ol className="space-y-3">
            {entries.map((e, i) => (
              <li key={i} className="rounded-2xl border border-line p-4" data-testid="passport-entry">
                <p className="font-semibold">{e.title}</p>
                <p>{e.hostName}</p>
                <p className="text-sm text-muted">
                  {[e.startsAt ? formatSlotTime(e.startsAt, locale) : null, formatDuration(e.durationMinutes, locale)].filter(Boolean).join(' · ')}
                </p>
                {e.isDemo ? <DataBadge dict={dict} isDemo /> : null}
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted">{t.note}</p>
          <div data-print="hide">
            <PrintButton label={t.print} />
          </div>
        </>
      )}
      <div data-print="hide">
        <LinkButton href={`/${locale}/me`} variant="ghost">
          {dict.me.title}
        </LinkButton>
      </div>
    </div>
  )
}
