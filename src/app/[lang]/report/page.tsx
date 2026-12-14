import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { formatSlotTime } from '@/lib/format'
import type { Metrics } from '@/lib/metrics/metrics'
import { loadPlaceMetrics } from '@/server/repos/metrics'
import { DataBadge } from '@/components/ui/DataBadge'
import { Skeleton } from '@/components/ui/Skeleton'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.report.title} — ${dict.brand.name}` }
}

export default async function ReportPage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-display">{dict.report.title}</h1>
        <p className="text-lg text-muted">{dict.report.lead}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Report locale={locale} dict={dict} />
      </Suspense>
    </div>
  )
}

const ORDER = ['shareWithContact30d', 'baselineShareWithContact', 'contactsTotal', 'usersWithContact30d', 'contactsPerUser30d', 'reinviteRate', 'baselineMedian', 'students', 'openOpportunities'] as const

function show(key: (typeof ORDER)[number], m: Metrics, noData: string): string {
  const v = m[key]
  if (v === null) return noData
  if (key === 'reinviteRate' || key === 'shareWithContact30d' || key === 'baselineShareWithContact') return `${Math.round(v * 100)}%`
  if (key === 'contactsPerUser30d' || key === 'baselineMedian') return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(v)
  return String(v)
}

async function Report({ locale, dict }: { locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const { real, demo, computedAt } = await loadPlaceMetrics('temirtau')
  const r = dict.report
  const demoHasData = demo.contactsTotal > 0 || demo.openOpportunities > 0
  return (
    <div className="space-y-10">
      <section aria-labelledby="real" className="space-y-4">
        <h2 id="real" className="text-title">{r.real}</h2>
        <MetricGrid m={real} dict={dict} testId="metrics-real" />
        <p className="text-sm text-muted">{fill(r.computedAt, { time: formatSlotTime(computedAt, locale) })}</p>
        <p className="text-sm">{r.honesty}</p>
      </section>
      {demoHasData ? (
        <section aria-labelledby="demo" className="space-y-4 rounded-3xl border border-dashed border-line p-4">
          <h2 id="demo" className="text-title">{r.demo}</h2>
          <DataBadge dict={dict} isDemo />
          <p className="text-sm text-muted">{r.demoNote}</p>
          <MetricGrid m={demo} dict={dict} testId="metrics-demo" />
        </section>
      ) : null}
    </div>
  )
}

function MetricGrid({ m, dict, testId }: { m: Metrics; dict: Dictionary; testId: string }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2" data-testid={testId}>
      {ORDER.map((key) => (
        <div key={key} className="space-y-1 rounded-2xl bg-surface p-4" data-metric={key}>
          <dt className="font-semibold">{dict.report.metric[key].label}</dt>
          <dd
            className={m[key] === null ? 'py-2 text-lg font-semibold text-muted' : 'font-display text-4xl font-bold text-accent'}
            data-value
          >
            {show(key, m, dict.report.noData)}
          </dd>
          <dd className="text-sm text-muted">{dict.report.metric[key].def}</dd>
        </div>
      ))}
    </dl>
  )
}
