import Link from 'next/link'
import { getDictionary, getLocale } from '@/i18n/dictionaries'
import { InfoBlocks } from '@/components/features/InfoBlocks'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.rules.title} — ${dict.brand.name}` }
}

/** One set of safety rules for students, hosts and the team. */
export default async function RulesPage() {
  const locale = await getLocale()
  const r = (await getDictionary()).rules
  return (
    <article className="space-y-8" data-testid="rules">
      <header className="space-y-3">
        <h1 className="text-display">{r.title}</h1>
        <p className="text-lg text-muted">{r.lead}</p>
      </header>
      <InfoBlocks blocks={r.blocks} />
      <nav className="flex flex-col gap-3">
        <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2" href={`/${locale}/org/safety`}>
          {r.safetyLink}
        </Link>
        <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2" href={`/${locale}/privacy`}>
          {r.privacyLink}
        </Link>
      </nav>
    </article>
  )
}
