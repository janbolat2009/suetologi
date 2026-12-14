import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { getCurrentSession } from '@/server/session'
import { pageSeesDemo } from '@/server/viewer'
import { getConditions } from '@/server/repos/conditions'
import { loadPlaceSnapshot } from '@/server/repos/place-snapshot'
import { bookable, matchConditions } from '@/lib/match/match'
import { LinkButton } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { NeedSession } from '@/components/features/NeedSession'
import { PathCard, PathPair } from '@/components/features/PathCard'
import { ShareImage } from '@/components/features/ShareImage'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.path.title} — ${dict.brand.name}`, robots: { index: false } }
}

export default async function PathPage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-display">{dict.path.title}</h1>
        <p className="text-lg text-muted">{dict.path.lead}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Paths locale={locale} dict={dict} />
      </Suspense>
    </div>
  )
}

async function Paths({ locale, dict }: { locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const session = await getCurrentSession()
  if (!session) return <NeedSession locale={locale} dict={dict} />
  const conditions = await getConditions(session.id)
  if (!conditions.length)
    return (
      <div className="space-y-4">
        <p className="text-lg">{dict.path.noConditions}</p>
        <LinkButton href={`/${locale}/conditions`}>{dict.path.toConditions}</LinkButton>
      </div>
    )
  const now = new Date()
  const data = await loadPlaceSnapshot(session.placeId, locale, { showDemo: await pageSeesDemo(session) })
  const { verdicts, coverage, today } = matchConditions({ conditions, interests: session.interests, data, now })
  const notYet = verdicts.filter((v) => v.status !== 'have')
  const call = bookable(data.opportunities, now).find((o) => o.kind === 'mentor_call')
  const p = dict.path

  return (
    <div className="space-y-8">
      <PathPair>
        <PathCard tone="stay" title={p.stay.title} cta={{ href: today[0] ? `/${locale}/o/${today[0].opportunityId}` : `/${locale}/opportunities`, label: p.stay.step }}>
          <p className="text-lg font-semibold" data-testid="path-coverage">
            {fill(p.stay.coverage, { have: coverage.have, total: coverage.total })}
          </p>
          {notYet.length ? (
            <>
              <p className="text-sm text-muted">{p.stay.missingTitle}</p>
              <ul className="list-disc space-y-1 pl-5">
                {notYet.map((v) => (
                  <li key={v.conditionId}>{dict.conditions.items[v.conditionId].title}</li>
                ))}
              </ul>
            </>
          ) : (
            <p>{p.stay.allThere}</p>
          )}
        </PathCard>
        <PathCard
          tone="go"
          title={p.go.title}
          cta={call ? { href: `/${locale}/o/${call.id}`, label: p.go.step } : { href: `/${locale}/calc`, label: p.go.stepNoCalls }}
        >
          <p className="text-sm text-muted">{p.go.lead}</p>
          <ul className="list-disc space-y-1 pl-5">
            {p.go.checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </PathCard>
      </PathPair>
      <ShareImage
        have={coverage.have}
        total={coverage.total}
        t={{ title: p.imageTitle, line: fill(p.imageLine, { have: coverage.have, total: coverage.total }), footer: p.imageFooter, shareText: p.shareText, button: p.share, note: p.shareNote }}
      />
      <LinkButton href={`/${locale}/conditions`} variant="ghost">
        {p.toConditions}
      </LinkButton>
    </div>
  )
}
