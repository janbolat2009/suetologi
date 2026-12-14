'use client'

import { useEffect } from 'react'

export type ErrorCopy = { title: string; lead: string; retry: string }

/** The layout leaves the three strings in a <template id="error-copy">; read them when the screen is shown. */
export function readErrorCopy(doc: Pick<Document, 'getElementById'> | undefined = typeof document === 'undefined' ? undefined : document): ErrorCopy | null {
  const d = doc?.getElementById('error-copy')?.dataset
  return d?.title && d.lead && d.retry ? { title: d.title, lead: d.lead, retry: d.retry } : null
}

/** Plain words in the page's language and one way forward. */
export function ErrorScreen({ error, retry, copy }: { error: unknown; retry: () => void; copy: ErrorCopy | null }) {
  useEffect(() => {
    // The server already logs the cause without row data; here only a short marker for the browser console.
    console.error('[tandau] page error', error instanceof Error ? error.name : 'unknown')
  }, [error])
  return (
    <section className="rise-in space-y-4 py-6" data-testid="error-page" role="alert">
      {copy ? <h1 className="text-display">{copy.title}</h1> : null}
      {copy ? <p className="text-lg text-muted">{copy.lead}</p> : null}
      {/* Same look as Button primary/lg, written out so this always-loaded chunk does not pull the Button module (and Link). */}
      <button
        type="button"
        onClick={() => retry()}
        className="pressable inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-accent px-7 text-center text-base font-semibold text-accent-ink shadow-card hover:brightness-110"
      >
        {copy?.retry ?? '↻'}
      </button>
    </section>
  )
}
