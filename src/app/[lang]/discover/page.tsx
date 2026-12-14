import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { HOME_PLACE } from '@/lib/calc/places'
import { buildDiscovery } from '@/lib/discovery'
import { listTeenOrgs } from '@/server/repos/teen-orgs'
import { listOpenedOrgIds } from '@/server/repos/discovery'
import { getCurrentSession } from '@/server/session'
import { pageSeesDemo } from '@/server/viewer'
import { LinkButton } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Skeleton } from '@/components/ui/Skeleton'
import { DiscoveryMap } from '@/components/features/DiscoveryMap'
import '@/components/features/discovery.css'

export const metadata = { robots: { index: false } }

/** "Discovery map": a place of Temirtau opens only after a real meeting there. */
export default async function DiscoverPage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <h1 className="text-display">{dict.discover.title}</h1>
        <p className="text-lg text-muted">{dict.discover.lead}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-[440px] w-full" />}>
        <Discover locale={locale} dict={dict} />
      </Suspense>
    </div>
  )
}

async function Discover({ locale, dict }: { locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const t = dict.discover
  const [session, showDemo] = await Promise.all([getCurrentSession(), pageSeesDemo()])
  const orgs = (await listTeenOrgs(HOME_PLACE, { showDemo })).filter((o) => o.status === 'verified' && o.acceptsTeens)
  const opened = session ? await listOpenedOrgIds(session.id) : []
  const map = buildDiscovery(orgs, opened)
  if (map.total === 0)
    return (
      <div className="space-y-4">
        <p className="font-medium">{t.empty}</p>
        <LinkButton href={`/${locale}/opportunities`}>{dict.me.toOpps}</LinkButton>
      </div>
    )
  const share = Math.round((map.opened / map.total) * 100)
  return (
    <div className="space-y-6">
      <div className="space-y-2" data-testid="discover-progress" data-opened={map.opened} data-total={map.total}>
        <p className="font-display text-2xl font-bold">{fill(t.progress, { n: map.opened, total: map.total })}</p>
        <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="block h-3 w-full" aria-hidden>
          <rect width="100" height="4" rx="2" className="fill-surface-2" />
          {share > 0 ? <rect width={share} height="4" rx="2" className="dm-bar fill-stay" /> : null}
        </svg>
        <p className="text-sm text-muted">{map.opened === 0 ? t.zero : t.how}</p>
      </div>

      <DiscoveryMap points={map.points} label={t.title} openedLabel={t.opened} lockedLabel={t.locked} />

      <section aria-labelledby="discover-list" className="space-y-3">
        <h2 id="discover-list" className="text-title">{t.listTitle}</h2>
        <ul className="divide-y divide-line border-y border-line">
          {map.points.map((p) => (
            <li key={p.id} className="flex items-start gap-3 py-3" data-testid="discover-place" data-opened={p.opened}>
              <span aria-hidden className={p.opened ? 'mt-1 text-stay' : 'mt-1 text-muted'}>{p.opened ? '●' : '?'}</span>
              <span className="space-y-1">
                <span className="block font-semibold">{p.name}</span>
                <span className="block text-sm text-muted">{p.opened ? t.opened : fill(t.lockedSlots, { n: p.openSlots })}</span>
                {p.isDemo ? <DataBadge dict={dict} isDemo /> : null}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-sm text-muted">{t.note}</p>
      <div className="flex flex-wrap gap-2">
        <LinkButton href={`/${locale}/opportunities`}>{dict.me.toOpps}</LinkButton>
        {session ? (
          <LinkButton href={`/${locale}/passport`} variant="secondary">
            {dict.passport.link}
          </LinkButton>
        ) : null}
      </div>
    </div>
  )
}
