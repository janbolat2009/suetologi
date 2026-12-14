import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { getCurrentSession } from '@/server/session'
import { loadCalcData } from '@/server/repos/calc'
import { calcStayOrGo, INDUSTRIES, INTEREST_INDUSTRY, type Range, type Side } from '@/lib/calc/calc'
import { HOME_PLACE } from '@/lib/calc/places'
import { COMPARISON_PLACES } from '@/lib/validation/calc'
import type { SideValues } from '@/lib/tamyr/analysis'
import { buttonClass } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Tamyr } from '@/components/features/Tamyr'

type Query = Promise<Record<string, string | string[] | undefined>>

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.tamyr.metaTitle} — ${dict.brand.name}` }
}

/**
 * «Тамыр»: two roots, stay and go; each category the student picks grows a branch into both.
 * Figures come from the same checked data as the calculator; the summary is prepared, not generated.
 */
export default async function TamyrPage({ searchParams }: PageProps<'/[lang]/tamyr'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-display">{dict.tamyr.title}</h1>
        <p className="text-lg text-muted">{dict.tamyr.lead}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-[32rem] w-full" />}>
        <Roots query={searchParams} locale={locale} dict={dict} />
      </Suspense>
    </div>
  )
}

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

async function Roots({ query, locale, dict }: { query: Query; locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const q = await query
  const away = COMPARISON_PLACES.find((p) => p === one(q.away)) ?? 'astana'
  let industry = INDUSTRIES.find((i) => i === one(q.industry))
  if (!industry) {
    const session = await getCurrentSession()
    industry = (session?.interests[0] && INTEREST_INDUSTRY[session.interests[0]]) || 'all'
  }
  const [home, there] = await Promise.all([loadCalcData(HOME_PLACE, industry, locale), loadCalcData(away, industry, locale)])
  const result = calcStayOrGo({ home, away: there, livesWithFamily: false })
  const nf = new Intl.NumberFormat('ru-RU')
  // A no-break space keeps «₸» on the same line as its number in the narrow branch cells.
  const money = (r: Range | null) =>
    r === null
      ? null
      : (r.min === r.max ? fill(dict.calc.moneyOne, { amount: nf.format(r.min) }) : fill(dict.calc.money, { min: nf.format(r.min), max: nf.format(r.max) })).replace(' ₸', '\u00a0₸')
  const values = (side: Side, data: typeof home): SideValues => ({
    salary: money(side.income),
    start: money(side.start),
    rent: money(data.costs.rent_1room),
    food: money(data.costs.food),
    transport: money(data.costs.transport),
    costs: money(side.costs),
    leftover: money(side.leftover),
  })
  const t = dict.tamyr
  const field = 'block min-h-12 w-full rounded-[var(--radius-field)] border-2 border-line bg-surface px-3 font-semibold focus:border-accent'
  return (
    <div className="space-y-6">
      <form method="get" action={`/${locale}/tamyr`} className="grid gap-3 sm:grid-cols-3 sm:items-end" data-testid="tamyr-form">
        <label className="space-y-2">
          <span className="block text-sm font-semibold">{t.form.away}</span>
          <select name="away" defaultValue={away} className={field}>
            {COMPARISON_PLACES.map((p) => (
              <option key={p} value={p}>
                {dict.calc.cities[p]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2">
          <span className="block text-sm font-semibold">{t.form.industry}</span>
          <select name="industry" defaultValue={industry} className={field}>
            {INDUSTRIES.map((i) => (
              <option key={i} value={i}>
                {dict.calc.industries[i]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonClass('secondary', 'lg')}>
          {t.form.submit}
        </button>
      </form>
      {result.home.hasDemo || result.away.hasDemo ? <DataBadge dict={dict} isDemo /> : null}
      <Tamyr
        t={t}
        titles={{ stay: dict.calc.stayTitle, go: dict.calc.goTitle[away] }}
        values={{ stay: values(result.home, home), go: values(result.away, there) }}
        calcHref={`/${locale}/calc?away=${away}&industry=${industry}`}
      />
    </div>
  )
}
