'use client'

import { ErrorScreen, readErrorCopy } from '@/components/shell/ErrorScreen'

/** Any page of /[lang] that fails to render. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} copy={readErrorCopy()} />
}
