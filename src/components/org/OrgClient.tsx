'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { qualifiesForGroupReview } from '@/lib/group-task'
import type { OpportunityTemplate } from '@/lib/repeat-opportunity'
import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { send, uuid } from '@/lib/client/send'
import { formatDuration } from '@/lib/format'
import { INTERESTS, type Interest } from '@/lib/catalog/interests'
import { Button } from '@/components/ui/Button'
import { ChipGroup } from '@/components/ui/ChipGroup'
import { ChoiceGroup } from '@/components/ui/ChoiceGroup'
import { Notice } from '@/components/ui/Notice'
import { StepProgress } from '@/components/ui/StepProgress'
import { TextField } from '@/components/ui/TextField'

type T = Pick<Dictionary, 'org' | 'errors'>

/** "2026-12-20T10:00" typed on any phone means Temirtau time (UTC+5), whatever the phone's own zone. */
export function temirtauToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null
  const d = new Date(`${local}:00+05:00`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function temirtauNow(): string {
  return new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 16)
}

export function OrgLoginButton({ token, locale, t }: { token: string; locale: 'kk' | 'ru'; t: T }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function signIn() {
    setBusy(true)
    setError(null)
    const { data, error } = await send('/api/org/login', 'POST', { token }, t.errors)
    if (data) return router.replace(`/${locale}/org`)
    setError(error)
    setBusy(false)
  }
  return (
    <div className="space-y-3">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button size="lg" loading={busy} onClick={signIn}>
        {t.org.loginButton}
      </Button>
    </div>
  )
}

export function OrgLogout({ locale, t }: { locale: 'kk' | 'ru'; t: T }) {
  const router = useRouter()
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await send('/api/org/logout', 'POST', {}, t.errors)
        router.replace(`/${locale}/org`)
        router.refresh()
      }}
    >
      {t.org.logout}
    </Button>
  )
}

type Can = { confirm: boolean; decline: boolean; propose: boolean; complete: boolean; noShow: boolean }

export function OrgBookingActions({ bookingId, can, t }: { bookingId: string; can: Can; t: T }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [proposing, setProposing] = useState(false)

  async function act(body: { action: string; proposedAt?: string }) {
    setBusy(body.action)
    setError(null)
    const { error } = await send(`/api/org/bookings/${bookingId}`, 'PATCH', body, t.errors)
    setBusy(null)
    if (error) return setError(error)
    setProposing(false)
    router.refresh()
  }

  function propose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const iso = temirtauToIso(String(new FormData(event.currentTarget).get('proposedAt') ?? ''))
    if (!iso || new Date(iso).getTime() <= Date.now()) return setError(t.org.form.needDate)
    void act({ action: 'propose_time', proposedAt: iso })
  }

  if (!Object.values(can).some(Boolean)) return null
  return (
    <div className="space-y-3">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {can.confirm ? (
          <Button variant="stay" loading={busy === 'confirm'} onClick={() => act({ action: 'confirm' })}>
            {t.org.confirm}
          </Button>
        ) : null}
        {can.propose && !proposing ? (
          <Button variant="secondary" onClick={() => setProposing(true)}>
            {t.org.propose}
          </Button>
        ) : null}
        {can.decline ? (
          <Button
            variant="ghost"
            loading={busy === 'decline'}
            onClick={() => {
              if (window.confirm(t.org.declineConfirm)) void act({ action: 'decline' })
            }}
          >
            {t.org.decline}
          </Button>
        ) : null}
        {can.complete ? (
          <Button variant="stay" loading={busy === 'complete'} onClick={() => act({ action: 'complete' })}>
            {t.org.complete}
          </Button>
        ) : null}
        {can.noShow ? (
          <Button variant="secondary" loading={busy === 'no_show'} onClick={() => act({ action: 'no_show' })}>
            {t.org.noShow}
          </Button>
        ) : null}
      </div>
      {proposing ? (
        <form onSubmit={propose} className="flex flex-wrap items-end gap-2">
          <TextField name="proposedAt" type="datetime-local" label={t.org.proposeLabel} min={temirtauNow()} required className="w-auto" />
          <Button type="submit" loading={busy === 'propose_time'}>
            {t.org.proposeSend}
          </Button>
        </form>
      ) : null}
    </div>
  )
}

export function SlotStatusButton({ id, status, t }: { id: string; status: string; t: T }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const next = status === 'published' ? 'closed' : 'published'
  return (
    <Button
      variant="ghost"
      loading={busy}
      onClick={async () => {
        setBusy(true)
        await send(`/api/org/opportunities/${id}`, 'PATCH', { status: next }, t.errors)
        setBusy(false)
        router.refresh()
      }}
    >
      {next === 'closed' ? t.org.closeSlot : t.org.reopenSlot}
    </Button>
  )
}

const OPP_KINDS = ['job_shadow', 'micro_task', 'excursion', 'mentor_call', 'volunteer'] as const
type Kind = (typeof OPP_KINDS)[number]
const FORMATS = ['group', 'public_place', 'online', 'phone'] as const
type Format = (typeof FORMATS)[number]
const DURATIONS = ['60', '120', '180', '240'] as const
const AGES = ['14', '15', '16', '17', '18'] as const

type FormT = Pick<Dictionary, 'org' | 'errors' | 'kinds' | 'interests' | 'opps' | 'common'>

/** Three short steps: what → when and how many → format and safety. One POST at the end. */
export function NewOpportunityForm({ locale, allowedKinds, template, t }: { locale: 'kk' | 'ru'; allowedKinds: string[]; template?: OpportunityTemplate; t: FormT }) {
  const router = useRouter()
  const f = t.org.form
  const kinds = OPP_KINDS.filter((k) => allowedKinds.length === 0 || allowedKinds.includes(k))
  const previousDuration = template?.durationMinutes
  const durations: readonly string[] = previousDuration && previousDuration >= 30 && previousDuration <= 480
    ? [...new Set([...DURATIONS, String(previousDuration)])].sort((a, b) => Number(a) - Number(b))
    : DURATIONS
  const publicationId = useRef<string | null>(null)
  const [step, setStep] = useState(0)
  const [kind, setKind] = useState<Kind | null>(template?.kind ?? kinds[0] ?? null)
  const [titleRu, setTitleRu] = useState(template?.titleRu ?? '')
  const [titleKk, setTitleKk] = useState(template?.titleKk ?? '')
  const [descriptionRu, setDescription] = useState(template?.descriptionRu ?? '')
  const [descriptionKk, setDescriptionKk] = useState(template?.descriptionKk ?? '')
  const [taskBrief, setTaskBrief] = useState(template?.taskBrief ?? '')
  const [groupReview, setGroupReview] = useState(template?.groupReview ?? false)
  const withReview = kind === 'micro_task' && groupReview
  const [tags, setTags] = useState<Interest[]>(template?.tags ?? [])
  const [when, setWhen] = useState('')
  const [duration, setDuration] = useState(durations.includes(String(previousDuration)) ? String(previousDuration) : '120')
  const [capacity, setCapacity] = useState(template ? '' : '3')
  const [format, setFormat] = useState<Format>(template?.groupFormat ?? 'group')
  const [locationText, setLocation] = useState(template?.locationText ?? '')
  const [minAge, setMinAge] = useState(template ? String(template.minAge) : '14')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function check(s: number): string | null {
    if (s === 0 && titleRu.trim().length < 3) return f.needTitle
    if (s === 0 && tags.length === 0) return f.needTags
    if (s === 0 && withReview && !taskBrief.trim()) return f.reviewNeedsTask
    if (s === 1) {
      const iso = temirtauToIso(when)
      if (!iso || new Date(iso).getTime() <= Date.now()) return f.needDate
      if (!Number.isInteger(Number(capacity)) || Number(capacity) < 1 || Number(capacity) > 20) return f.needCapacity
      if (withReview && !qualifiesForGroupReview({ kind, groupFormat: 'group', capacity: Number(capacity), taskBrief })) return f.reviewNeedsGroup
    }
    if (s === 2 && (withReview || format === 'group' || format === 'public_place') && !locationText.trim()) return f.needLocation
    if (s === 2 && !agreed) return f.needSafety
    return null
  }

  async function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = check(step)
    setError(problem)
    if (problem) return
    if (step < 2) return setStep(step + 1)
    publicationId.current ??= uuid()
    setBusy(true)
    const { data, error } = await send(
      '/api/org/opportunities',
      'POST',
      {
        kind,
        titleRu,
        titleKk,
        descriptionRu,
        descriptionKk,
        publicationId: publicationId.current,
        taskBrief,
        groupReview: withReview,
        tags,
        startsAt: temirtauToIso(when),
        durationMinutes: Number(duration),
        capacity: Number(capacity),
        locationText: !withReview && (format === 'online' || format === 'phone') ? '' : locationText,
        groupFormat: withReview ? 'group' : format,
        minAge: Number(minAge),
        safetyAgreed: agreed,
      },
      t.errors,
    )
    if (data?.id) return router.push(`/${locale}/org?created=1`)
    setError(error)
    setBusy(false)
  }

  const textArea = 'w-full rounded-2xl border border-line bg-surface px-4 py-3 text-base'
  return (
    <form onSubmit={next} className="space-y-6" noValidate>
      <StepProgress step={step + 1} total={3} label={fill(f.step, { n: step + 1, total: 3 })} />
      <h2 className="text-xl font-bold">{f.steps[step]}</h2>
      {step === 0 ? (
        <div className="space-y-5">
          <ChoiceGroup
            name="kind"
            legend={f.kind}
            hint={allowedKinds.length ? f.kindsAgreed : undefined}
            options={kinds.map((k) => ({ value: k, label: t.kinds[k] }))}
            value={kind}
            onChange={setKind}
          />
          <TextField name="titleRu" label={f.titleRu} hint={f.titleRuHint} value={titleRu} onChange={(e) => setTitleRu(e.target.value)} maxLength={140} required />
          <TextField name="titleKk" label={f.titleKk} value={titleKk} onChange={(e) => setTitleKk(e.target.value)} maxLength={140} />
          <label className="block space-y-2">
            <span className="font-semibold">{f.description}</span>
            <textarea className={textArea} rows={3} maxLength={2000} value={descriptionRu} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="block space-y-2">
            <span className="font-semibold">{f.descriptionKk}</span>
            <textarea className={textArea} rows={3} maxLength={2000} value={descriptionKk} onChange={(e) => setDescriptionKk(e.target.value)} />
          </label>
          <label className="block space-y-2">
            <span className="font-semibold">{f.taskBrief}</span>
            <textarea className={textArea} rows={3} maxLength={2000} value={taskBrief} onChange={(e) => setTaskBrief(e.target.value)} />
          </label>
          {kind === 'micro_task' ? (
            <div className="space-y-1">
              <label className="flex min-h-11 items-center gap-3 font-semibold">
                <input type="checkbox" className="size-5" checked={groupReview} onChange={(e) => setGroupReview(e.target.checked)} />
                {f.groupReview}
              </label>
              <p className="text-sm text-muted">{f.reviewHint}</p>
            </div>
          ) : null}
          <ChipGroup
            name="tags"
            legend={f.tags}
            options={INTERESTS.map((i) => ({ value: i, label: t.interests[i] }))}
            values={tags}
            max={3}
            counterText={fill(f.tagsCounter, { n: tags.length, max: 3 })}
            maxText={fill(f.tagsMax, { max: 3 })}
            onChange={setTags}
          />
        </div>
      ) : null}
      {step === 1 ? (
        <div className="space-y-5">
          <TextField name="startsAt" type="datetime-local" label={f.time} min={temirtauNow()} value={when} onChange={(e) => setWhen(e.target.value)} required />
          <ChoiceGroup
            name="duration"
            legend={f.duration}
            options={durations.map((d) => ({ value: d, label: formatDuration(Number(d), locale) }))}
            value={duration}
            onChange={setDuration}
          />
          <TextField name="capacity" type="number" inputMode="numeric" min={1} max={20} label={f.capacity} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </div>
      ) : null}
      {step === 2 ? (
        <div className="space-y-5">
          <ChoiceGroup
            name="format"
            legend={f.format}
            options={(withReview ? ['group'] as const : FORMATS).map((g) => ({ value: g, label: t.opps.groupFormat[g] }))}
            value={withReview ? 'group' : format}
            onChange={setFormat}
          />
          {withReview || format === 'group' || format === 'public_place' ? (
            <TextField name="locationText" label={f.location} hint={f.locationHint} value={locationText} onChange={(e) => setLocation(e.target.value)} maxLength={200} />
          ) : null}
          <ChoiceGroup
            name="minAge"
            legend={f.minAge}
            options={AGES.map((a) => ({ value: a, label: fill(f.ageOption, { n: a }) }))}
            value={minAge}
            onChange={setMinAge}
          />
          <fieldset className="space-y-3 rounded-2xl border border-line bg-surface p-4">
            <legend className="px-1 font-semibold">{f.safety}</legend>
            <ul className="list-disc space-y-1 pl-5">
              {f.safetyRules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <label className="flex min-h-11 items-center gap-3 font-semibold">
              <input type="checkbox" className="size-5 accent-[var(--color-stay)]" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              {f.safetyAgree}
            </label>
          </fieldset>
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {step > 0 ? (
          <Button type="button" variant="secondary" onClick={() => (setError(null), setStep(step - 1))}>
            {t.common.back}
          </Button>
        ) : null}
        <Button type="submit" size="lg" loading={busy}>
          {step < 2 ? t.common.next : f.publish}
        </Button>
      </div>
    </form>
  )
}


type TgT = Pick<Dictionary, 'orgTelegram' | 'errors'>

/** Link or unlink the host's Telegram. The bot link opens Telegram; coming back refreshes the status. */
export function OrgTelegram({ linked, configured, locale, t }: { linked: boolean; configured: boolean; locale: 'kk' | 'ru'; t: TgT }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const tt = t.orgTelegram

  async function connect() {
    setBusy(true)
    setError(null)
    const { data, error } = await send('/api/org/telegram', 'POST', { lang: locale }, t.errors)
    setBusy(false)
    if (!data) return setError(error)
    setUrl(data.url)
    window.addEventListener('focus', () => router.refresh(), { once: true })
    window.location.assign(data.url)
  }
  async function disconnect() {
    setBusy(true)
    const { error } = await send('/api/org/telegram', 'DELETE', {}, t.errors)
    setBusy(false)
    if (error) return setError(error)
    router.refresh()
  }

  if (!configured) return <p className="text-muted" data-testid="org-telegram">{tt.notConfigured}</p>
  return (
    <div className="space-y-3" data-testid="org-telegram" data-linked={linked ? 'yes' : 'no'}>
      <p>{linked ? tt.on : tt.off}</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {linked ? (
        <Button variant="secondary" loading={busy} onClick={disconnect}>
          {tt.disconnect}
        </Button>
      ) : (
        <>
          <Button loading={busy} onClick={connect}>
            {tt.connect}
          </Button>
          <p className="text-sm text-muted">{tt.connectHint}</p>
          {url ? (
            <a className="font-semibold underline underline-offset-2" href={url} data-testid="org-telegram-link">
              t.me
            </a>
          ) : null}
        </>
      )}
    </div>
  )
}
