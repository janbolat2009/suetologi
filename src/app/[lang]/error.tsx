'use client'

import { useEffect } from 'react'
import { useErrorCopy } from '@/components/shell/ErrorCopy'
import { Button } from '@/components/ui/Button'

/** Any page of /[lang] that fails to render: plain words in the page's language and one way forward. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const copy = useErrorCopy()
  useEffect(() => {
    // The server already logs the cause without row data; here only a short marker for the browser console.
    console.error('[tandau] page error', error instanceof Error ? error.name : 'unknown')
  }, [error])
  return (
    <section className="rise-in space-y-4 py-6" data-testid="error-page" role="alert">
      <h1 className="text-display">{copy?.title ?? '—'}</h1>
      {copy ? <p className="text-lg text-muted">{copy.lead}</p> : null}
      <Button size="lg" onClick={() => retry()}>
        {copy?.retry ?? '↻'}
      </Button>
    </section>
  )
}
