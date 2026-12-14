import { Suspense } from 'react'
import { getDictionary, getLocale } from '@/i18n/dictionaries'
import { opportunityId } from '@/lib/validation/opportunity'
import { getCurrentSession } from '@/server/session'
import { LinkButton } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { OnboardingStepper } from '@/components/features/OnboardingStepper'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.onboarding.title} — ${dict.brand.name}` }
}

export default async function StartPage({ searchParams }: PageProps<'/[lang]/start'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <Suspense fallback={<Skeleton className="h-80 w-full" />}>
        <StartGate locale={locale} dict={dict} query={searchParams} />
      </Suspense>
    </div>
  )
}

/** A student who already answered gets "continue" instead of the questions again. */
async function StartGate({
  locale,
  dict,
  query,
}: {
  locale: 'kk' | 'ru'
  dict: Awaited<ReturnType<typeof getDictionary>>
  query: PageProps<'/[lang]/start'>['searchParams']
}) {
  const [session, params] = await Promise.all([getCurrentSession(), query])
  const restart = params.again === '1'
  const invitation = opportunityId(params.opportunity)
  const continueHref = invitation ? `/${locale}/o/${invitation}` : `/${locale}/conditions`
  const restartHref = `/${locale}/start?again=1${invitation ? `&opportunity=${invitation}` : ''}`
  if (session && !restart) {
    return (
      <section className="space-y-5">
        <h1 className="text-display">{dict.onboarding.existing.title}</h1>
        <p className="text-lg text-muted">{dict.onboarding.existing.text}</p>
        <div className="flex flex-wrap gap-3">
          <LinkButton href={continueHref} size="lg">
            {dict.onboarding.existing.continue}
          </LinkButton>
          <LinkButton href={restartHref} variant="ghost" size="lg">
            {dict.onboarding.existing.restart}
          </LinkButton>
        </div>
      </section>
    )
  }
  const t = { onboarding: dict.onboarding, interests: dict.interests, code: dict.code, common: dict.common, errors: dict.errors }
  return <OnboardingStepper locale={locale} t={t} continueHref={continueHref} />
}
