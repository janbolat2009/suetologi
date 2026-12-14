import Link from 'next/link'
import { Suspense } from 'react'
import { opportunityId } from '@/lib/validation/opportunity'
import { getDictionary, getLocale } from '@/i18n/dictionaries'
import { RestoreForm } from '@/components/features/RestoreForm'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.restore.title} — ${dict.brand.name}` }
}

export default async function RestorePage({ searchParams }: PageProps<'/[lang]/restore'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-7">
      <h1 className="text-display">{dict.restore.title}</h1>
      <Suspense fallback={null}>
        <RestoreGate locale={locale} dict={dict} query={searchParams} />
      </Suspense>
    </div>
  )
}

async function RestoreGate({ locale, dict, query }: {
  locale: 'kk' | 'ru'
  dict: Awaited<ReturnType<typeof getDictionary>>
  query: PageProps<'/[lang]/restore'>['searchParams']
}) {
  const invitation = opportunityId((await query).opportunity)
  const continueHref = invitation ? `/${locale}/o/${invitation}` : `/${locale}/conditions`
  return (
    <>
      <RestoreForm continueHref={continueHref} t={{ restore: dict.restore, errors: dict.errors }} />
      <p>
        <Link href={`/${locale}/start?again=1${invitation ? `&opportunity=${invitation}` : ''}`} className="font-semibold text-accent underline underline-offset-4">
          {dict.restore.noCode}
        </Link>
      </p>
    </>
  )
}
