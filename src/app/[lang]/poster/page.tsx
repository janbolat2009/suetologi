import type { Metadata } from 'next'
import { headers } from 'next/headers'
import QRCode from 'qrcode'
import { Suspense } from 'react'
import { opportunityId } from '@/lib/validation/opportunity'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { getOpenOpportunity } from '@/server/repos/opportunities'
import { pageSeesDemo } from '@/server/viewer'
import { Skeleton } from '@/components/ui/Skeleton'
import { Logo } from '@/components/ui/Logo'
import { PrintButton } from '@/components/shell/PrintButton'

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary()
  return { title: dict.poster.metaTitle, robots: { index: false } }
}

/**
 * A printable A4 poster with a QR code for a school corridor or a stand.
 * `?o=<id>` makes one for a single open invitation. The code is drawn on the server: no image service.
 */
export default async function PosterPage({ searchParams }: PageProps<'/[lang]/poster'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] w-full" />}>
      <Poster query={searchParams} locale={locale} dict={dict} />
    </Suspense>
  )
}

async function Poster({
  query,
  locale,
  dict,
}: {
  query: Promise<Record<string, string | string[] | undefined>>
  locale: 'kk' | 'ru'
  dict: Dictionary
}) {
  const id = opportunityId((await query).o)
  const opp = id ? await getOpenOpportunity(id, locale, { showDemo: await pageSeesDemo() }) : null
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  const url = `${proto}://${host}/${locale}${id ? `/o/${id}` : ''}`
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1b1a2b', light: '#ffffff' } })

  return (
    <div className="space-y-6">
      <div className="space-y-3 print:hidden">
        <p className="text-muted">{dict.poster.printHint}</p>
        <PrintButton label={dict.poster.print} />
      </div>
      <article
        data-testid="poster"
        className="poster mx-auto flex max-w-xl flex-col items-center gap-6 rounded-3xl border border-line bg-white p-8 text-center text-[#1b1a2b]"
      >
        <div className="flex items-center gap-2">
          <Logo className="size-10" />
          <span className="font-display text-2xl font-bold">{dict.brand.name}</span>
        </div>
        <p className="text-eyebrow text-[#c93f0b]">{dict.home.eyebrow}</p>
        <h1 className="text-display">{opp ? `${dict.poster.invite}: ${opp.title}` : id ? dict.poster.invite : dict.home.title}</h1>
        {opp?.isDemo ? <p>{dict.badge.demo}</p> : null}
        {id ? null : <p className="text-lg">{dict.home.lead}</p>}
        {/* qrcode returns a plain SVG built from the URL above; nothing user-written goes into it. */}
        <div className="w-64 max-w-full" role="img" aria-label={url} dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="font-semibold">{dict.poster.scan}</p>
        <p className="break-all font-mono text-sm">{url}</p>
        <p className="text-sm">
          {dict.home.ctaNote} · {dict.poster.privacy}
        </p>
      </article>
    </div>
  )
}
