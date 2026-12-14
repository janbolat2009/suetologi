'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { hasLocale } from '@/i18n/config'
import { FALLBACK } from '@/i18n/fallback'

/**
 * Shown instead of a page that failed to render (for example the database did not answer),
 * in the page's language. Without it Next shows its own English "Application error".
 * The header, language switch and footer of the layout stay on screen.
 */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const params = useParams<{ lang: string }>()
  const locale = hasLocale(params.lang) ? params.lang : 'ru'
  const t = FALLBACK[locale]
  useEffect(() => {
    // Only the digest reaches the browser in production; it matches the server log line.
    console.error(error instanceof Error && 'digest' in error ? `digest ${String(error.digest)}` : error)
  }, [error])
  return (
    <div className="space-y-6" role="alert" data-testid="page-error">
      <h1 className="text-display">{t.errorTitle}</h1>
      <p className="text-lg">{t.errorText}</p>
      <div className="flex flex-wrap items-center gap-4">
        <Button size="lg" onClick={() => retry()}>
          {t.retry}
        </Button>
        <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2" href={`/${locale}`}>
          {t.home}
        </Link>
      </div>
    </div>
  )
}
