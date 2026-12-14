'use client'

import Link from 'next/link'
import { useOffline } from 'next/offline'
import { useEffect, useRef, useState } from 'react'
import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { apiErrorText } from '@/lib/client/api-error'
import { detectLite } from '@/lib/lite'
import { flush, idbStore, OUTBOX_EVENT } from '@/lib/offline/queue'
import { LOCALE_COOKIE } from '@/i18n/config'
import { Notice } from '@/components/ui/Notice'

type Note = { id: string; tone: 'success' | 'error'; text: string; href?: string }

/**
 * Lives in the layout: registers the service worker, switches on Lite mode, shows that the network is gone,
 * and sends bookings that were made without network once it is back.
 */
export function AppShell({ locale, t }: { locale: 'kk' | 'ru'; t: Pick<Dictionary, 'offline' | 'errors'> }) {
  const offline = useOffline()
  const [notes, setNotes] = useState<Note[]>([])
  // Texts come from the server and may be a new object on each render; the effect must run once.
  const texts = useRef(t)
  useEffect(() => {
    texts.current = t
  }, [t])

  // The language of the page on screen is the remembered one. The switch link sets it in onClick too, but a tap
  // before the page has hydrated (slow phone) is a plain link without it; the page that opens then sets it here.
  useEffect(() => {
    if (!document.cookie.split('; ').includes(`${LOCALE_COOKIE}=${locale}`))
      document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`
  }, [locale])

  useEffect(() => {
    const lite = new URLSearchParams(location.search).get('lite')
    if (lite === '1' || (lite !== '0' && detectLite(navigator as Parameters<typeof detectLite>[0])))
      document.documentElement.dataset.lite = ''

    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator)
      navigator.serviceWorker.register('/sw.js').catch(() => null)

    if (!('indexedDB' in window)) return
    const store = idbStore()
    let running = false
    let again = false
    const run = async (): Promise<void> => {
      if (!navigator.onLine) return
      // A booking queued while a send is running is picked up by one more pass right after it.
      if (running) return void (again = true)
      running = true
      again = false
      try {
        const t = texts.current
        const r = await flush(store, (url, init) => fetch(url, init))
        const next: Note[] = []
        for (const { item, data } of r.sent) {
          const d = data as { bookingId?: string; parentPath?: string } | null
          if (d?.bookingId && d.parentPath) sessionStorage.setItem(`tandau:parent:${d.bookingId}`, location.origin + d.parentPath)
          next.push({
            id: item.id,
            tone: 'success',
            text: fill(t.offline.sent, { title: item.label }),
            href: d?.bookingId ? `/${locale}/b/${d.bookingId}` : undefined,
          })
        }
        for (const { item, body } of r.dropped)
          next.push({ id: item.id, tone: 'error', text: fill(t.offline.dropped, { title: item.label, error: apiErrorText(body, t.errors) }) })
        if (next.length) setNotes((old) => [...old, ...next])
      } catch {
        // IndexedDB can be blocked (private mode on some phones): nothing was queued then either.
      } finally {
        running = false
      }
      if (again) return run()
    }
    // Offline, the router's own fetch for the next page cannot succeed and would wait for the network.
    // A full page load lets the service worker answer with the copy saved on the phone.
    const onClick = (e: MouseEvent) => {
      if (navigator.onLine || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target || a.origin !== location.origin) return
      e.preventDefault()
      e.stopPropagation()
      location.assign(a.href)
    }
    window.addEventListener('click', onClick, true)
    const onVisible = () => document.visibilityState === 'visible' && run()
    run()
    window.addEventListener('online', run)
    window.addEventListener(OUTBOX_EVENT, run)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('online', run)
      window.removeEventListener(OUTBOX_EVENT, run)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [locale])

  // The live region is always in the page and only its content comes and goes: a region added together with its text
  // is often not announced by screen readers.
  const empty = !offline && notes.length === 0
  return (
    <div className={empty ? undefined : 'mx-auto max-w-3xl space-y-2 px-4 pt-3'} aria-live="polite" data-testid={empty ? undefined : 'app-shell'}>
      {offline ? (
        <div data-testid="offline-banner">
          <Notice tone="info" className="text-sm">
            {t.offline.banner}
          </Notice>
        </div>
      ) : null}
      {notes.map((n) => (
        <Notice key={n.id} tone={n.tone}>
          {n.text}{' '}
          {n.href ? (
            <Link className="underline underline-offset-2" href={n.href}>
              {t.offline.open}
            </Link>
          ) : null}
        </Notice>
      ))}
    </div>
  )
}
