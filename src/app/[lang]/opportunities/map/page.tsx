import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { HOME_PLACE } from '@/lib/calc/places'
import { listTeenOrgs } from '@/server/repos/teen-orgs'
import { pageSeesDemo } from '@/server/viewer'
import { LinkButton } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Skeleton } from '@/components/ui/Skeleton'
import { OrgMapLoader } from '@/components/map/OrgMapLoader'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.map.metaTitle} — ${dict.brand.name}` }
}

/** F4: who takes teenagers. Only organizations checked by the team; the list works offline, the map needs the network. */
export default async function MapPage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-display">{dict.map.title}</h1>
        <p className="text-lg text-muted">{dict.map.lead}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-80 w-full" />}>
        <Orgs locale={locale} dict={dict} />
      </Suspense>
      <div className="flex flex-wrap gap-2">
        <LinkButton href={`/${locale}/discover`} size="lg">
          {dict.discover.link}
        </LinkButton>
        <LinkButton href={`/${locale}/opportunities`} variant="secondary" size="lg">
          {dict.map.toOpps}
        </LinkButton>
      </div>
    </div>
  )
}

async function Orgs({ locale, dict }: { locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const orgs = (await listTeenOrgs(HOME_PLACE, { showDemo: await pageSeesDemo() })).filter((o) => o.status === 'verified' && o.acceptsTeens)
  const m = dict.map
  const href = `/${locale}/opportunities`
  const points = orgs.flatMap((o) =>
    o.lat !== null && o.lng !== null
      ? [{ id: o.id, name: o.name, lat: o.lat, lng: o.lng, isDemo: o.isDemo, href, linkLabel: fill(m.invitations, { n: o.openSlots }) }]
      : [],
  )
  return (
    <div className="space-y-8">
      {points.length ? <OrgMapLoader points={points} attribution={m.attribution} label={m.title} offline={m.offline} /> : null}
      <section aria-labelledby="org-list" className="space-y-3">
        <h2 id="org-list" className="text-title">{m.listTitle}</h2>
        {orgs.length ? (
          <ul className="divide-y divide-line border-y border-line">
            {orgs.map((o) => (
              <li key={o.id} className="space-y-1 py-4" data-testid="map-org">
                <span className="block font-display text-lg font-semibold leading-snug">{o.name}</span>
                {o.address ? <span className="block text-sm text-muted">{o.address}</span> : null}
                {o.lat === null || o.lng === null ? <span className="block text-sm text-muted">{m.noCoords}</span> : null}
                <span className="block text-sm">{fill(m.invitations, { n: o.openSlots })}</span>
                {o.isDemo ? <DataBadge dict={dict} isDemo /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="font-medium">{m.empty}</p>
        )}
      </section>
    </div>
  )
}
