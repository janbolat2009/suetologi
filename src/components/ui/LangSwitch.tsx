'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { LOCALE_COOKIE } from '@/i18n/config'

type Props = { current: 'kk' | 'ru'; label: string }

function otherLocale(current: Props['current']) {
  return current === 'ru' ? 'kk' : 'ru'
}

/** The link itself. Used as-is for the Suspense fallback (leads to the other language's home). */
export function LangLink({ current, label, href }: Props & { href?: string }) {
  const other = otherLocale(current)
  return (
    <Link
      href={href ?? `/${other}`}
      hrefLang={other}
      onClick={() => {
        document.cookie = `${LOCALE_COOKIE}=${other}; path=/; max-age=31536000; samesite=lax`
      }}
      className="pressable inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-semibold"
    >
      {label}
    </Link>
  )
}

/** Same page in the other language. Reads the URL, so it sits inside <Suspense> on dynamic routes. */
export function LangSwitch(props: Props) {
  const pathname = usePathname() ?? `/${props.current}`
  const target = pathname.replace(/^\/(kk|ru)(?=\/|$)/, `/${otherLocale(props.current)}`)
  const query = useSearchParams()?.toString()
  return <LangLink {...props} href={query ? `${target}?${query}` : target} />
}
