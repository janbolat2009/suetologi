'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import type { Dictionary } from '@/i18n/dictionaries'
import { TIME_PREFERENCES, type TimePreference } from '@/lib/booking/time-preference'
import { send, uuid } from '@/lib/client/send'
import { haptic } from '@/lib/client/haptic'
import { idbStore } from '@/lib/offline/queue'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { TextField } from '@/components/ui/TextField'

const parentKey = (id: string) => `tandau:parent:${id}`

export function BookForm({
  opportunityId,
  title,
  canRequestTime,
  locale,
  t,
}: {
  opportunityId: string
  title: string
  canRequestTime: boolean
  locale: 'kk' | 'ru'
  t: Pick<Dictionary, 'opp' | 'errors' | 'offline'>
}) {
  const router = useRouter()
  // One key per screen: a double tap or a retry on a slow network books only once.
  const [key] = useState(uuid)
  const [timePreference, setTimePreference] = useState<TimePreference | ''>('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [queued, setQueued] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const f = new FormData(event.currentTarget)
    const nickname = String(f.get('nickname') ?? '').trim()
    const body = { opportunityId, idempotencyKey: key, nickname: nickname || undefined, timePreference: timePreference || undefined, website: String(f.get('website') ?? '') || undefined }
    const { data, error, network } = await send('/api/bookings', 'POST', body, t.errors)
    if (data?.bookingId) {
      if (data.parentPath) sessionStorage.setItem(parentKey(data.bookingId), location.origin + data.parentPath)
      haptic()
      return router.push(`/${locale}/b/${data.bookingId}`)
    }
    // No network: keep the booking on this phone; the app shell sends it when the network is back.
    // The same idempotency key makes a late double send book once.
    if (network) {
      const saved = await idbStore()
        .put({ id: key, url: '/api/bookings', body, label: title, lang: locale, createdAt: Date.now() })
        .then(() => true)
        .catch(() => false)
      if (saved) {
        haptic()
        setQueued(true)
        setBusy(false)
        return
      }
    }
    setError(error)
    setBusy(false)
  }

  if (queued)
    return (
      <div data-testid="booking-queued">
        <Notice tone="info">{t.offline.queued}</Notice>
      </div>
    )
  return (
    <form onSubmit={submit} className="space-y-4">
      <TextField name="nickname" label={t.opp.nickname} hint={t.opp.nicknameHint} maxLength={24} autoComplete="off" />
      {canRequestTime ? (
        <div className="space-y-2">
          <label htmlFor="time-preference" className="block font-semibold">{t.opp.timeChoice}</label>
          <select
            id="time-preference"
            aria-describedby={timePreference ? "time-preference-hint" : undefined}
            className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2"
            value={timePreference}
            onChange={(event) => setTimePreference(event.target.value as TimePreference | '')}
          >
            <option value="">{t.opp.originalTime}</option>
            {TIME_PREFERENCES.map((value) => <option value={value} key={value}>{t.opp.timePreference[value]}</option>)}
          </select>
          {timePreference ? <p id="time-preference-hint" className="text-sm text-muted">{t.opp.timeHint}</p> : null}
        </div>
      ) : null}
      {/* Honeypot: hidden from people and screen readers, bots fill it. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" size="lg" loading={busy} className="w-full sm:w-auto">
        {timePreference ? t.opp.requestTime : t.opp.book}
      </Button>
    </form>
  )
}

export function ParentLink({ bookingId, t }: { bookingId: string; t: Pick<Dictionary, 'booking' | 'errors'> }) {
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Right after booking, the link from the server is waiting in this tab.
  useEffect(() => {
    const saved = sessionStorage.getItem(parentKey(bookingId))
    if (saved) setUrl(saved) // eslint-disable-line react-hooks/set-state-in-effect -- reads browser storage once on mount
  }, [bookingId])

  async function fresh() {
    setBusy(true)
    const { data, error } = await send(`/api/bookings/${bookingId}/parent-link`, 'POST', {}, t.errors)
    if (data?.parentPath) {
      const full = location.origin + data.parentPath
      sessionStorage.setItem(parentKey(bookingId), full)
      setUrl(full)
    }
    setError(error)
    setBusy(false)
  }

  async function copy() {
    await navigator.clipboard?.writeText(url!).catch(() => null)
    setCopied(true)
  }

  if (!url)
    return (
      <div className="space-y-2">
        <Button variant="go" onClick={fresh} loading={busy}>
          {t.booking.getLink}
        </Button>
        <p className="text-sm text-muted">{t.booking.newLinkNote}</p>
        {error ? <Notice tone="error">{error}</Notice> : null}
      </div>
    )
  const message = `${t.booking.shareText} ${url}`
  return (
    <div className="space-y-3">
      <p className="break-all rounded-xl bg-surface-2 px-3 py-2 font-mono text-sm" data-testid="parent-url">
        {url}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={copy}>
          {copied ? t.booking.copied : t.booking.copy}
        </Button>
        <a
          className="pressable inline-flex min-h-11 items-center rounded-full bg-go px-5 text-sm font-semibold text-on-go"
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          WhatsApp
        </a>
        <a
          className="pressable inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-5 text-sm font-semibold"
          href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(t.booking.shareText)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Telegram
        </a>
      </div>
    </div>
  )
}

export function BookingActions({
  bookingId,
  canCancel,
  canAccept,
  t,
}: {
  bookingId: string
  canCancel: boolean
  canAccept: boolean
  t: Pick<Dictionary, 'booking' | 'errors'>
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function act(action: 'cancel' | 'accept_time') {
    if (action === 'cancel' && !window.confirm(t.booking.cancelConfirm)) return
    setBusy(true)
    const { error } = await send(`/api/bookings/${bookingId}`, 'PATCH', { action }, t.errors)
    setError(error)
    setBusy(false)
    if (!error) router.refresh()
  }
  if (!canCancel && !canAccept) return null
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canAccept ? (
          <Button variant="stay" onClick={() => act('accept_time')} loading={busy}>
            {t.booking.acceptTime}
          </Button>
        ) : null}
        {canCancel ? (
          <Button variant="ghost" onClick={() => act('cancel')} loading={busy}>
            {t.booking.cancel}
          </Button>
        ) : null}
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  )
}

export function ParentAck({ token, already, t }: { token: string; already: boolean; t: Pick<Dictionary, 'parent' | 'errors'> }) {
  const [done, setDone] = useState(already)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (done) return <Notice tone="success">{already ? t.parent.ackedBefore : t.parent.acked}</Notice>
  return (
    <div className="space-y-2">
      <Button
        variant="stay"
        size="lg"
        loading={busy}
        onClick={async () => {
          setBusy(true)
          const { error } = await send(`/api/parent/${token}/ack`, 'POST', {}, t.errors)
          setBusy(false)
          setError(error)
          if (!error) setDone(true)
        }}
      >
        {t.parent.ack}
      </Button>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  )
}

const REASONS = ['unsafe', 'inappropriate', 'fake', 'other'] as const

/** Opens in place (no extra page): reason, optional text, emergency numbers. */
export function ComplaintForm({
  targetType,
  targetId,
  t,
}: {
  targetType: 'org' | 'opportunity' | 'mentor'
  targetId: string
  t: Pick<Dictionary, 'complaint' | 'errors'>
}) {
  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reason) return
    setBusy(true)
    const text = String(new FormData(event.currentTarget).get('text') ?? '').trim()
    const { error } = await send('/api/complaints', 'POST', { targetType, targetId, reason, text: text || undefined }, t.errors)
    setBusy(false)
    setError(error)
    if (!error) setDone(true)
  }

  return (
    <details className="rounded-card border border-line bg-surface px-4 py-3">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-danger">{t.complaint.open}</summary>
      {done ? (
        <Notice tone="success" className="mt-3">
          {t.complaint.done}
        </Notice>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-3">
          <fieldset className="space-y-2">
            <legend className="font-semibold">{t.complaint.title}</legend>
            {REASONS.map((r) => (
              <label key={r} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-5" />
                {t.complaint.reasons[r]}
              </label>
            ))}
          </fieldset>
          <label className="block space-y-1">
            <span className="font-semibold">{t.complaint.text}</span>
            <textarea name="text" maxLength={1000} rows={3} className="block w-full rounded-xl border border-line bg-surface px-3 py-2" />
            <span className="text-sm text-muted">{t.complaint.textHint}</span>
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" variant="danger" loading={busy} disabled={!reason}>
            {t.complaint.submit}
          </Button>
        </form>
      )}
      <p className="mt-3 text-sm text-muted">{t.complaint.urgent}</p>
    </details>
  )
}
