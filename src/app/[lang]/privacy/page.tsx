import Link from 'next/link'
import { getDictionary, getLocale } from '@/i18n/dictionaries'
import { InfoBlocks } from '@/components/features/InfoBlocks'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.privacy.title} — ${dict.brand.name}` }
}

/** What Tandau stores and for how long. Every line here must match the schema and the purge job. */
export default async function PrivacyPage() {
  const locale = await getLocale()
  const p = (await getDictionary()).privacy
  return (
    <article className="space-y-8" data-testid="privacy">
      <header className="space-y-3">
        <h1 className="text-display">{p.title}</h1>
        <p className="text-lg text-muted">{p.lead}</p>
        <p className="text-sm text-muted">{p.updated}</p>
      </header>
      <InfoBlocks blocks={p.blocks} />
      <p>{p.demand}</p>
      <section className="space-y-2 border-l-4 border-stay pl-4">
        <h2 className="text-xl font-bold">{p.parentsTitle}</h2>
        <p>{p.parents}</p>
      </section>
      <nav className="flex flex-col gap-3">
        <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2" href={`/${locale}/me`}>
          {p.meLink}
        </Link>
        <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2" href={`/${locale}/rules`}>
          {p.rulesLink}
        </Link>
      </nav>
    </article>
  )
}
