import Link from 'next/link'
import { Suspense } from 'react'
import { getDictionary, getLocale } from '@/i18n/dictionaries'
import { LinkButton } from '@/components/ui/Button'
import { Pass } from '@/components/ui/Pass'
import { Skeleton } from '@/components/ui/Skeleton'
import { Skyline } from '@/components/ui/Skyline'
import { OpenCounter } from '@/components/features/OpenCounter'
import { FactsList } from '@/components/features/FactsList'

const PLACE_ID = 'temirtau'
const HOME_FORMATS = ['job_shadow', 'micro_task', 'mentor_call'] as const

export default async function HomePage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  const steps = [dict.home.steps.one, dict.home.steps.two, dict.home.steps.three]

  return (
    <div className="space-y-10">
      <section className="space-y-5">
        <p className="text-eyebrow text-accent">{dict.home.eyebrow}</p>
        <h1 className="text-display">{dict.home.title}</h1>
        <p className="max-w-2xl text-lg text-muted">{dict.home.lead}</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <LinkButton href={`/${locale}/start`} size="lg">
            {dict.home.cta}
          </LinkButton>
          <span className="text-sm font-semibold text-muted">{dict.home.ctaNote}</span>
        </div>
      </section>

      <Pass
        className="rise-in"
        stub={
          <div className="space-y-2">
            <p className="text-eyebrow text-muted">{dict.home.formatsLabel}</p>
            <ul className="flex flex-wrap gap-2">
              {HOME_FORMATS.map((kind) => (
                <li key={kind} className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold">
                  {dict.kinds[kind]}
                </li>
              ))}
            </ul>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_minmax(0,20rem)] sm:items-end">
          <p className="text-eyebrow text-accent sm:col-span-2">{dict.home.passLabel}</p>
          <Skyline className="h-14 w-full sm:order-2 sm:h-24" />
          <Suspense fallback={<Skeleton className="h-16 w-full" />}>
            <OpenCounter dict={dict} locale={locale} placeId={PLACE_ID} />
          </Suspense>
          <Link href={`/${locale}/opportunities`} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 sm:col-span-2">
            {dict.opps.all}
          </Link>
        </div>
      </Pass>

      <section id="how" aria-labelledby="how-title" className="space-y-5">
        <h2 id="how-title" className="text-title">
          {dict.home.stepsTitle}
        </h2>
        <ol className="path-steps">
          {steps.map((step, i) => (
            <li key={i} className="rise-in" style={{ ['--i' as string]: i + 1 }}>
              <h3 className="font-display text-lg font-semibold leading-snug">{step.title}</h3>
              <p className="mt-1 text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="facts-title" className="space-y-3">
        <h2 id="facts-title" className="text-title">
          {dict.home.factsTitle}
        </h2>
        <p className="text-sm text-muted">{dict.home.factsNote}</p>
        <Suspense fallback={<Skeleton className="h-48 w-full" />}>
          <FactsList dict={dict} locale={locale} placeId={PLACE_ID} />
        </Suspense>
      </section>

      <section className="space-y-4 border-l-4 border-go pl-4">
        <p className="text-lg font-semibold">{dict.home.leaving}</p>
        <p className="text-sm text-muted">{dict.home.noAccount}</p>
      </section>

      <LinkButton href={`/${locale}/start`} size="lg" className="w-full sm:w-auto">
        {dict.home.cta}
      </LinkButton>
    </div>
  )
}
