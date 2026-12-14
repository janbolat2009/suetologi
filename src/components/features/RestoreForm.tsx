'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { Dictionary } from '@/i18n/dictionaries'
import { apiErrorText } from '@/lib/client/api-error'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'

export function RestoreForm({ continueHref, t }: { continueHref: string; t: Pick<Dictionary, 'restore' | 'errors'> }) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault()
        setSending(true)
        setError(null)
        try {
          const res = await fetch('/api/sessions/restore', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ code }),
          })
          if (res.ok) return router.push(continueHref)
          setError(apiErrorText(await res.json().catch(() => null), t.errors))
        } catch {
          setError(navigator.onLine ? t.errors.internal : t.errors.offline)
        } finally {
          setSending(false)
        }
      }}
    >
      <TextField
        name="code"
        label={t.restore.label}
        hint={t.restore.hint}
        error={error}
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        spellCheck={false}
        inputMode="text"
        maxLength={12}
        required
        minLength={8}
      />
      <Button type="submit" size="lg" loading={sending} disabled={code.replace(/[\s-]/g, '').length < 8}>
        {t.restore.submit}
      </Button>
    </form>
  )
}
