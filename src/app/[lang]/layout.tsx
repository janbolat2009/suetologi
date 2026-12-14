import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import '../globals.css'
import { locales } from '@/i18n/config'
import { getDictionary, getLocale } from '@/i18n/dictionaries'
import { LangLink, LangSwitch } from '@/components/ui/LangSwitch'
import { Logo } from '@/components/ui/Logo'
import { AppShell } from '@/components/shell/AppShell'

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }))
}

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary()
  return {
    title: dict.meta.title,
    description: dict.meta.description,
    icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
    appleWebApp: { capable: true, title: dict.brand.name, statusBarStyle: 'default' },
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf6ef' },
    { media: '(prefers-color-scheme: dark)', color: '#12111c' },
  ],
}

export default async function RootLayout({ children }: LayoutProps<'/[lang]'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <html lang={locale}>
      <body className="min-h-dvh">
        <header className="glass glass-bar sticky top-0 z-40" style={{ viewTransitionName: 'site-header' }}>
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2">
            <Link href={`/${locale}`} className="flex min-h-11 items-center gap-2" aria-label={dict.brand.name}>
              <Logo className="size-8" />
              <span className="font-display text-lg font-bold">{dict.brand.name}</span>
            </Link>
            <Suspense fallback={<LangLink current={locale} label={dict.common.switchTo} />}>
              <LangSwitch current={locale} label={dict.common.switchTo} />
            </Suspense>
          </div>
        </header>
        <AppShell locale={locale} t={{ offline: dict.offline, errors: dict.errors }} />
        <main className="mx-auto max-w-3xl px-4 pb-24 pt-6">{children}</main>
        {/* Words for the error screen, in the page's language, as plain HTML: no dictionary and no extra JS in the browser. */}
        <template id="error-copy" data-title={dict.errorPage.title} data-lead={dict.errorPage.lead} data-retry={dict.errorPage.retry} />
        <footer className="mx-auto max-w-3xl space-y-2 px-4 pb-10 text-sm text-muted">
          <nav className="flex flex-wrap gap-x-5">
            <Link className="inline-flex min-h-11 min-w-11 items-center justify-center underline underline-offset-2" href={`/${locale}/privacy`}>
              {dict.footer.privacy}
            </Link>
            <Link className="inline-flex min-h-11 min-w-11 items-center justify-center underline underline-offset-2" href={`/${locale}/rules`}>
              {dict.footer.rules}
            </Link>
            <Link className="inline-flex min-h-11 min-w-11 items-center justify-center underline underline-offset-2" href={`/${locale}/report`}>
              {dict.footer.report}
            </Link>
            <Link className="inline-flex min-h-11 min-w-11 items-center justify-center underline underline-offset-2" href={`/${locale}/me`}>
              {dict.footer.me}
            </Link>
            <Link className="inline-flex min-h-11 min-w-11 items-center justify-center underline underline-offset-2" href={`/${locale}/survey`}>
              {dict.footer.survey}
            </Link>
            {(['calc', 'ladder', 'opportunities/map', 'lesson'] as const).map((path) => (
              <Link key={path} className="inline-flex min-h-11 min-w-11 items-center justify-center underline underline-offset-2" href={`/${locale}/${path}`}>
                {dict.footer[path === 'opportunities/map' ? 'map' : path]}
              </Link>
            ))}
          </nav>
          <p>{dict.footer.demoNote}</p>
        </footer>
      </body>
    </html>
  )
}
