import Link from 'next/link'
import { getLocale } from '@/i18n/dictionaries'
import { FALLBACK } from '@/i18n/fallback'

/** "Page not found" in the page's language, inside the usual header and footer. */
export default async function NotFound() {
  const locale = await getLocale()
  const t = FALLBACK[locale]
  return (
    <div className="space-y-6" data-testid="not-found">
      <h1 className="text-display">{t.notFoundTitle}</h1>
      <p className="text-lg">{t.notFoundText}</p>
      <ul className="space-y-2">
        <li>
          <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2" href={`/${locale}`}>
            {t.home}
          </Link>
        </li>
        <li>
          <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2" href={`/${locale}/opportunities`}>
            {t.opportunities}
          </Link>
        </li>
      </ul>
    </div>
  )
}
