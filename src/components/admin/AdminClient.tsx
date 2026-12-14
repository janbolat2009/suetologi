'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent, type ReactNode } from 'react'
import type { Dictionary } from '@/i18n/dictionaries'
import { apiErrorText } from '@/lib/client/api-error'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { TextField } from '@/components/ui/TextField'
import { parseCoords } from '@/lib/geo'

type Errors = Dictionary['errors']

/** JSON request to the admin API; refreshes the server-rendered lists on success. */
export function useApi(errors: Errors) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  async function call<T = unknown>(url: string, method: string, body: unknown): Promise<T | null> {
    setError(null)
    try {
      const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const data = res.status === 204 ? null : await res.json().catch(() => null)
      if (!res.ok) {
        setError(apiErrorText(data, errors))
        return null
      }
      startTransition(() => router.refresh())
      return (data ?? {}) as T
    } catch {
      setError(errors.offline)
      return null
    }
  }
  return { call, pending, error }
}

export function StaffLogin({ errors }: { errors: Errors }) {
  const { call, error } = useApi(errors)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    await call('/api/admin/login', 'POST', { password })
    setBusy(false)
  }
  return (
    <form onSubmit={submit} className="max-w-sm space-y-4">
      <TextField name="password" type="password" label="Пароль" autoComplete="current-password" required error={error} />
      <Button type="submit" loading={busy} size="lg">
        Войти
      </Button>
    </form>
  )
}

export function LogoutButton({ errors }: { errors: Errors }) {
  const { call, pending } = useApi(errors)
  return (
    <Button variant="ghost" loading={pending} onClick={() => call('/api/admin/logout', 'POST', {})}>
      Выйти
    </Button>
  )
}

export function DemoControls({ errors, locale, canReset }: { errors: Errors; locale: string; canReset: boolean }) {
  const { call, pending, error } = useApi(errors)
  const [message, setMessage] = useState<ReactNode>(null)
  async function quick() {
    const data = await call<{ orgId: string; opportunityId: string }>('/api/admin/demo/quick', 'POST', {})
    if (data) setMessage(<>Создано: «Демо: фотостудия» и приглашение «Съёмка с фотографом» по договорённости, без даты: «Состоялось» можно отметить сразу после подтверждения. Обе записи помечены как тестовые.</>)
  }
  async function reset() {
    if (!window.confirm('Удалить все тестовые данные? Настоящие организации и приглашения останутся.')) return
    const data = await call<{ deleted: Record<string, number> }>('/api/admin/demo/reset', 'POST', {})
    if (data) {
      const total = Object.values(data.deleted).reduce((a, b) => a + b, 0)
      setMessage(`Удалено тестовых записей: ${total}. Настоящие данные не тронуты.`)
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <Button variant="stay" onClick={quick} loading={pending}>
          Быстрое демо
        </Button>
        {canReset ? (
          <Button variant="danger" onClick={reset} loading={pending}>
            Сбросить тестовые данные
          </Button>
        ) : null}
        <a className="self-center text-sm font-semibold underline underline-offset-2" href={`/${locale}`}>
          Открыть главную
        </a>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : message ? <Notice tone="success">{message}</Notice> : null}
    </div>
  )
}

type OrgStatus = 'pending' | 'verified' | 'blocked'

const COORDS_LABEL = 'Точка на карте: широта, долгота (из 2ГИС или OpenStreetMap)'
const COORDS_ERROR = 'Точка не распознана: нужны два числа «широта, долгота» в пределах Казахстана, например 50.0547, 72.9647.'

/** Sets or clears the organization's point on the public map. */
export function OrgCoords({ id, lat, lng, errors }: { id: string; lat: number | null; lng: number | null; errors: Errors }) {
  const { call, pending, error } = useApi(errors)
  const [bad, setBad] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = clean(new FormData(event.currentTarget).get('coords'))
    const point = text ? parseCoords(text) : { lat: null, lng: null }
    setBad(!point)
    if (point) await call(`/api/admin/orgs/${id}`, 'PATCH', point)
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <Input label={COORDS_LABEL} name="coords" inputMode="decimal" defaultValue={lat !== null && lng !== null ? `${lat}, ${lng}` : ''} placeholder="50.0547, 72.9647" />
        <Button type="submit" variant="secondary" loading={pending}>
          Сохранить точку
        </Button>
      </div>
      {bad ? <Notice tone="error">{COORDS_ERROR}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </form>
  )
}

export function OrgStatusButtons({ id, status, errors }: { id: string; status: OrgStatus; errors: Errors }) {
  const { call, pending, error } = useApi(errors)
  const set = (verifiedStatus: OrgStatus) => call(`/api/admin/orgs/${id}`, 'PATCH', { verifiedStatus })
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status !== 'verified' ? (
          <Button variant="stay" onClick={() => set('verified')} loading={pending}>
            Проверена
          </Button>
        ) : null}
        {status !== 'blocked' ? (
          <Button variant="secondary" onClick={() => set('blocked')} loading={pending}>
            Заблокировать
          </Button>
        ) : null}
        {status !== 'pending' ? (
          <Button variant="ghost" onClick={() => set('pending')} loading={pending}>
            Вернуть на проверку
          </Button>
        ) : null}
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  )
}

/** A 7-day sign-in link for the organization's cabinet; send it to the host from the team's work account. */
export function OrgLoginLink({ id, errors }: { id: string; errors: Errors }) {
  const { call, pending, error } = useApi(errors)
  const [links, setLinks] = useState<{ ru: string; kk: string } | null>(null)
  async function make() {
    const data = await call<{ ruPath: string; kkPath: string }>(`/api/admin/orgs/${id}/login-link`, 'POST', {})
    if (data) setLinks({ ru: location.origin + data.ruPath, kk: location.origin + data.kkPath })
  }
  return (
    <div className="space-y-2">
      <Button variant="secondary" onClick={make} loading={pending}>
        {links ? 'Новая ссылка для входа' : 'Ссылка для входа в кабинет'}
      </Button>
      {links ? (
        <div className="space-y-1 text-sm">
          <p className="text-muted">Действует 7 дней. Новая ссылка отменяет старую.</p>
          <p className="break-all font-mono" data-testid="org-login-url">{links.ru}</p>
          <p className="break-all font-mono">{links.kk}</p>
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  )
}

export function OppStatusSelect({ id, status, errors }: { id: string; status: string; errors: Errors }) {
  const { call, pending, error } = useApi(errors)
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only">Статус</span>
      <select
        defaultValue={status}
        disabled={pending}
        onChange={(e) => call(`/api/admin/opportunities/${id}`, 'PATCH', { status: e.target.value })}
        className="min-h-11 rounded-xl border border-line bg-surface px-3"
      >
        <option value="published">Опубликовано</option>
        <option value="draft">Черновик</option>
        <option value="closed">Закрыто</option>
      </select>
      {error ? <span className="text-danger">{error}</span> : null}
    </label>
  )
}

export const field = 'block min-h-11 w-full rounded-xl border border-line bg-surface px-3'

export function Input({ label, name, ...rest }: { label: string; name: string } & React.ComponentProps<'input'>) {
  return (
    <label className="block space-y-1 text-sm font-semibold">
      <span>{label}</span>
      <input name={name} className={field} {...rest} />
    </label>
  )
}

export function Select({ label, name, options, ...rest }: { label: string; name: string; options: readonly (readonly [string, string])[] } & React.ComponentProps<'select'>) {
  return (
    <label className="block space-y-1 text-sm font-semibold">
      <span>{label}</span>
      <select name={name} className={field} {...rest}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

function Checks({ legend, name, options }: { legend: string; name: string; options: readonly (readonly [string, string])[] }) {
  return (
    <fieldset className="space-y-1 text-sm">
      <legend className="font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {options.map(([value, text]) => (
          <label key={value} className="inline-flex min-h-11 items-center gap-2">
            <input type="checkbox" name={name} value={value} className="size-5" />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export const opt = (o: Record<string, string>) => Object.entries(o) as [string, string][]
export const clean = (v: FormDataEntryValue | null) => {
  const s = typeof v === 'string' ? v.trim() : ''
  return s === '' ? undefined : s
}

type Labels = { interests: Record<string, string>; kinds: Record<string, string> }

const ORG_KIND = { business: 'Бизнес', clinic: 'Клиника', school: 'Школа', college: 'Колледж', university: 'Вуз', ngo: 'НКО', government: 'Госорган', other: 'Другое' }
const CHANNEL = { '': '—', phone: 'Телефон', telegram: 'Telegram', whatsapp: 'WhatsApp', email: 'Почта', site: 'Сайт' }
const GROUP = { group: 'Группой (2+ школьника)', public_place: 'В общественном месте', online: 'Онлайн', phone: 'По телефону' }

export function OrgForm({ errors, labels }: { errors: Errors; labels: Labels }) {
  const { call, pending, error } = useApi(errors)
  const [done, setDone] = useState<string | null>(null)
  const [coordsError, setCoordsError] = useState<string | null>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const f = new FormData(form)
    const coords = clean(f.get('coords'))
    const point = coords ? parseCoords(coords) : null
    if (coords && !point) {
      setDone(null)
      setCoordsError(COORDS_ERROR)
      return
    }
    setCoordsError(null)
    const body = {
      name: clean(f.get('name')),
      kind: f.get('kind'),
      descriptionRu: clean(f.get('descriptionRu')),
      descriptionKk: clean(f.get('descriptionKk')),
      addressText: clean(f.get('addressText')),
      ...(point ?? {}),
      tags: f.getAll('tags'),
      safeFormats: f.getAll('safeFormats'),
      hostFirstName: clean(f.get('hostFirstName')),
      contactChannel: clean(f.get('contactChannel')),
      contactValue: clean(f.get('contactValue')),
      complaintChannel: clean(f.get('complaintChannel')),
      source: clean(f.get('source')),
      sourceNote: clean(f.get('sourceNote')),
    }
    const data = await call<{ id: string }>('/api/admin/orgs', 'POST', body)
    if (data) {
      setDone(`Добавлено: ${body.name}. Статус «ждёт проверки», пока вы не нажмёте «Проверена».`)
      form.reset()
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Название *" name="name" required minLength={2} maxLength={120} />
        <Select label="Тип" name="kind" options={opt(ORG_KIND)} />
        <Input label="Описание (рус.)" name="descriptionRu" maxLength={1000} />
        <Input label="Описание (каз.)" name="descriptionKk" maxLength={1000} />
        <Input label="Адрес" name="addressText" maxLength={200} />
        <Input label={COORDS_LABEL} name="coords" inputMode="decimal" placeholder="50.0547, 72.9647" />
        <Input label="Имя принимающего (только имя)" name="hostFirstName" maxLength={40} />
        <Select label="Канал связи" name="contactChannel" options={opt(CHANNEL)} />
        <Input label="Контакт (рабочий, не личный)" name="contactValue" maxLength={120} />
        <Input label="Куда жаловаться" name="complaintChannel" maxLength={200} />
        <Input label="Источник * (кто звонил, когда, на что согласились)" name="source" required minLength={2} maxLength={200} />
      </div>
      <Input label="Заметка об источнике" name="sourceNote" maxLength={500} />
      <Checks legend="Сферы" name="tags" options={opt(labels.interests)} />
      <Checks legend="Безопасные форматы, на которые согласились" name="safeFormats" options={opt(labels.kinds)} />
      <Button type="submit" loading={pending}>
        Добавить организацию
      </Button>
      {coordsError ? <Notice tone="error">{coordsError}</Notice> : error ? <Notice tone="error">{error}</Notice> : done ? <Notice tone="success">{done}</Notice> : null}
    </form>
  )
}

export function OppForm({ errors, labels, orgs }: { errors: Errors; labels: Labels; orgs: { id: string; name: string }[] }) {
  const { call, pending, error } = useApi(errors)
  const [done, setDone] = useState<string | null>(null)
  if (orgs.length === 0) return <p className="text-muted">Сначала добавьте организацию.</p>
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const f = new FormData(form)
    const local = clean(f.get('startsAt'))
    const body = {
      orgId: f.get('orgId'),
      kind: f.get('kind'),
      titleRu: clean(f.get('titleRu')),
      titleKk: clean(f.get('titleKk')),
      descriptionRu: clean(f.get('descriptionRu')),
      descriptionKk: clean(f.get('descriptionKk')),
      taskBrief: clean(f.get('taskBrief')),
      tags: f.getAll('tags'),
      // The form's time is Temirtau time (UTC+5) whatever the admin's device says.
      startsAt: local ? `${local}:00+05:00` : undefined,
      durationMinutes: Number(f.get('durationMinutes')),
      capacity: Number(f.get('capacity')),
      locationText: clean(f.get('locationText')),
      groupFormat: f.get('groupFormat'),
      minAge: Number(f.get('minAge')),
    }
    const data = await call('/api/admin/opportunities', 'POST', body)
    if (data) {
      setDone(`Приглашение «${body.titleRu}» опубликовано.`)
      form.reset()
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Организация" name="orgId" options={orgs.map((o) => [o.id, o.name] as const)} />
        <Select label="Формат" name="kind" options={opt(labels.kinds)} />
        <Input label="Название (рус.) *" name="titleRu" required minLength={3} maxLength={140} />
        <Input label="Название (каз.)" name="titleKk" maxLength={140} />
        <Input label="Что будет (рус.)" name="descriptionRu" maxLength={2000} />
        <Input label="Что будет (каз.)" name="descriptionKk" maxLength={2000} />
        <Input label="Мини-задание" name="taskBrief" maxLength={2000} />
        <Input label="Когда (время Темиртау)" name="startsAt" type="datetime-local" />
        <Input label="Длительность, мин" name="durationMinutes" type="number" min={15} max={1200} defaultValue={120} required />
        <Input label="Мест" name="capacity" type="number" min={1} max={50} defaultValue={2} required />
        <Input label="Где (общее место, без домашних адресов)" name="locationText" maxLength={200} />
        <Select label="Как проходит" name="groupFormat" options={opt(GROUP)} />
        <Input label="Возраст от" name="minAge" type="number" min={14} max={18} defaultValue={14} required />
      </div>
      <Checks legend="Сферы" name="tags" options={opt(labels.interests)} />
      <p className="text-sm text-muted">Школьники видят приглашение, только когда организация проверена.</p>
      <Button type="submit" loading={pending}>
        Опубликовать приглашение
      </Button>
      {error ? <Notice tone="error">{error}</Notice> : done ? <Notice tone="success">{done}</Notice> : null}
    </form>
  )
}
