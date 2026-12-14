import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { listCareerPaths, listWages, type CareerPath, type WageStat } from '@/server/repos/calc'
import { INDUSTRIES } from '@/lib/calc/calc'
import { HOME_PLACE } from '@/lib/calc/places'
import { pageSeesDemo } from '@/server/viewer'
import { LinkButton } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.ladder.metaTitle} — ${dict.brand.name}` }
}

/** F7: career ladder 1–3–5. Paths only as employers told them; official wages next to them. */
export default async function LadderPage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-display">{dict.ladder.title}</h1>
        <p className="text-lg text-muted">{dict.ladder.lead}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-[32rem] w-full" />}>
        <Ladder locale={locale} dict={dict} />
      </Suspense>
      <div className="flex flex-col gap-3 sm:flex-row">
        <LinkButton href={`/${locale}/calc`} size="lg">
          {dict.ladder.toCalc}
        </LinkButton>
        <LinkButton href={`/${locale}/opportunities`} variant="secondary" size="lg">
          {dict.ladder.toOpps}
        </LinkButton>
      </div>
    </div>
  )
}

async function Ladder({ locale, dict }: { locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const [paths, wages] = await Promise.all([listCareerPaths(HOME_PLACE, locale, { showDemo: await pageSeesDemo() }), listWages(HOME_PLACE)])
  return (
    <div className="space-y-10">
      <section aria-labelledby="paths" className="space-y-4">
        <h2 id="paths" className="text-title">{dict.ladder.pathsTitle}</h2>
        {paths.length ? (
          <ul className="space-y-4">
            {paths.map((p) => (
              <PathItem key={p.id} path={p} dict={dict} />
            ))}
          </ul>
        ) : (
          <EmptyState testId="ladder-empty">
            <p>{dict.ladder.empty}</p>
          </EmptyState>
        )}
      </section>
      <Wages wages={wages} dict={dict} />
    </div>
  )
}

const nf = new Intl.NumberFormat('ru-RU')

function PathItem({ path, dict }: { path: CareerPath; dict: Dictionary }) {
  const l = dict.ladder
  return (
    <li className="space-y-4 rounded-3xl bg-surface p-5 shadow-card" data-testid="career-path">
      <div className="space-y-1">
        <h3 className="font-display text-xl font-bold leading-snug">{path.title}</h3>
        {path.industry ? <p className="text-sm text-muted">{dict.calc.industries[path.industry]}</p> : null}
        {path.isDemo ? <DataBadge dict={dict} isDemo /> : null}
      </div>
      <ol className="space-y-3 border-l-4 border-accent pl-4">
        {path.steps.map((s) => (
          <li key={s.year} className="space-y-1">
            <span className="text-eyebrow text-accent">{l.years[String(s.year) as '1' | '3' | '5']}</span>
            <span className="block font-semibold">{s.role}</span>
            <span className="block tabular-nums">
              {s.salaryMin !== null && s.salaryMax !== null
                ? fill(dict.calc.money, { min: nf.format(s.salaryMin), max: nf.format(s.salaryMax) })
                : l.noSalary}
            </span>
            <DataBadge dict={dict} isDemo={s.isDemo} asOf={s.source.asOf} geoLevel="city" source={s.source} />
          </li>
        ))}
      </ol>
    </li>
  )
}

function Wages({ wages, dict }: { wages: WageStat[]; dict: Dictionary }) {
  const l = dict.ladder
  const find = (industry: string, measure: 'mean' | 'median') => wages.find((w) => w.industry === industry && w.measure === measure)
  const rows = INDUSTRIES.map((i) => ({ i, mean: find(i, 'mean'), median: find(i, 'median') })).filter((r) => r.mean || r.median)
  const sources = [find('industry', 'mean') ?? wages.find((w) => w.measure === 'mean'), wages.find((w) => w.measure === 'median')].filter((w): w is WageStat => !!w)
  const money = (w?: WageStat) => (w ? fill(dict.calc.moneyOne, { amount: nf.format(w.amount) }) : dict.calc.noData)
  return (
    <section aria-labelledby="wages" className="space-y-4">
      <h2 id="wages" className="text-title">{l.wagesTitle}</h2>
      <p className="text-muted">{l.wagesLead}</p>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="wages-table">
            <thead>
              <tr className="border-b-2 border-line">
                <th scope="col" className="py-2 pr-3 font-semibold">{l.cols.industry}</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">{l.cols.mean}</th>
                <th scope="col" className="py-2 text-right font-semibold">{l.cols.median}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.i} className="border-b border-line">
                  <th scope="row" className="hyphens-auto py-2 pr-3 font-medium">{dict.calc.industries[r.i]}</th>
                  <td className="py-2 pr-3 text-right tabular-nums">{money(r.mean)}</td>
                  <td className="py-2 text-right tabular-nums">{money(r.median)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{l.wagesEmpty}</p>
      )}
      <p className="text-sm text-muted">{l.meanHint}</p>
      <ul className="space-y-2">
        {sources.map((w) => (
          <li key={w.measure} className="text-sm">
            <span className="block font-medium">
              {w.measure === 'mean' ? l.cols.mean : l.cols.median}, {w.period}
            </span>
            <DataBadge dict={dict} isDemo={false} asOf={w.source.asOf} geoLevel={w.geo} source={w.source} />
          </li>
        ))}
      </ul>
    </section>
  )
}
