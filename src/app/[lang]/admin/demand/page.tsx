import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { getDictionary, getLocale } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { getStaffRole } from '@/server/auth'
import { listOpportunityDemand } from '@/server/repos/opportunity-demand'
import { LinkButton } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'

export const metadata = { robots: { index: false } }

export default function DemandPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <DemandReport />
    </Suspense>
  )
}

async function DemandReport() {
  if ((await getStaffRole()) !== 'admin') notFound()
  const [dict, locale, groups] = await Promise.all([getDictionary(), getLocale(), listOpportunityDemand()])
  return (
    <div className="space-y-5" data-testid="demand-report">
      <h1 className="text-display">{dict.demand.reportTitle}</h1>
      <p>{dict.demand.reportExplanation}</p>
      {groups.length ? (
        <ul className="divide-y divide-line">
          {groups.map((group) => (
            <li key={`${group.interest}:${group.kind}:${group.timePreference}`} className="space-y-1 py-3">
              <p className="font-semibold">{dict.interests[group.interest]} · {dict.kinds[group.kind]}</p>
              <p>{dict.demand.times[group.timePreference]} · {fill(dict.demand.reportCount, { n: group.count })}</p>
            </li>
          ))}
        </ul>
      ) : <p>{dict.demand.reportEmpty}</p>}
      <LinkButton href={`/${locale}/admin`} variant="secondary">{dict.common.back}</LinkButton>
    </div>
  )
}
