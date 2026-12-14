import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { getStaffRole, type StaffRole } from '@/server/auth'
import { listOpportunities, listOrgs } from '@/server/repos/admin'
import { listComplaints, type ComplaintRow } from '@/server/repos/complaints'
import { listCareerPaths } from '@/server/repos/calc'
import { HOME_PLACE } from '@/lib/calc/places'
import { CareerPathDelete, CareerPathForm } from '@/components/admin/CareerPathAdmin'
import { Skeleton } from '@/components/ui/Skeleton'
import { Notice } from '@/components/ui/Notice'
import {
  DemoControls,
  LogoutButton,
  OppForm,
  OppStatusSelect,
  OrgForm,
  OrgLoginLink,
  OrgStatusButtons,
  OrgCoords,
  StaffLogin,
} from '@/components/admin/AdminClient'

// The team's tool: Russian only, never indexed (decision 30).
export const metadata: Metadata = { title: 'Админка — Таңдау', robots: { index: false, follow: false } }

export default async function AdminPage() {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8" lang="ru">
      <h1 className="text-display">Админка</h1>
      <Suspense fallback={<Skeleton className="h-80 w-full" />}>
        <AdminGate locale={locale} dict={dict} />
      </Suspense>
    </div>
  )
}

async function AdminGate({ locale, dict }: { locale: string; dict: Dictionary }) {
  const role = await getStaffRole()
  if (!role) {
    return (
      <section className="space-y-4">
        <p className="text-muted">
          Вход для команды и жюри. Пароль для жюри указан в разделе{' '}
          <a
            className="font-semibold underline underline-offset-2"
            href="https://github.com/janbolat2009/suetologi#путь-жюри"
            target="_blank"
            rel="noopener noreferrer"
          >
            «Путь жюри» в README
          </a>
          : с ним видны и меняются только тестовые данные.
        </p>
        <StaffLogin errors={dict.errors} />
      </section>
    )
  }
  return <Dashboard role={role} locale={locale} dict={dict} />
}

const STATUS = { pending: 'ждёт проверки', verified: 'проверена', blocked: 'заблокирована' } as const
const dateFmt = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Etc/GMT-5', dateStyle: 'medium', timeStyle: 'short' })

async function Dashboard({ role, locale, dict }: { role: StaffRole; locale: string; dict: Dictionary }) {
  const actor = { role }
  const [orgs, opps, paths, complaints] = await Promise.all([
    listOrgs(actor),
    listOpportunities(actor),
    listCareerPaths(HOME_PLACE, 'ru', { showDemo: true, demoOnly: role === 'demo' }),
    // Complaints may be about real organizations and carry a student's words: the team only.
    role === 'admin' ? listComplaints() : Promise.resolve([] as ComplaintRow[]),
  ])
  const labels = { interests: dict.interests, kinds: dict.kinds }
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">{role === 'admin' ? 'Вы вошли как администратор.' : 'Демо-вход для жюри.'}</p>
        <LogoutButton errors={dict.errors} />
      </div>
      <p>
        <Link className="font-semibold underline underline-offset-2" href={`/${locale}/admin/research`}>
          Журнал доказательств: интервью, гипотезы, тесты, опрос →
        </Link>
      </p>
      {role === 'demo' ? (
        <Notice>Вам видны только тестовые организации и приглашения. Всё, что вы создадите, тоже будет тестовым: школьники его не видят, а команда удаляет тестовые данные после проверки.</Notice>
      ) : null}

      {role === 'admin' ? (
        <Link className="font-semibold underline underline-offset-2" href={`/${locale}/admin/demand`}>
          {dict.demand.reportTitle}
        </Link>
      ) : null}

      {role === 'admin' ? <Complaints rows={complaints} dict={dict} /> : null}

      <section className="space-y-3" aria-labelledby="demo-title">
        <h2 id="demo-title" className="text-title">Демо за минуту</h2>
        <p className="text-sm text-muted">
          «Быстрое демо» создаёт проверенную тестовую организацию и одно приглашение.
          {role === 'admin' ? ' «Сбросить» удаляет все записи с пометкой «тестовые».' : null}
        </p>
        <DemoControls errors={dict.errors} locale={locale} canReset={role === 'admin'} />
      </section>

      <section className="space-y-4" aria-labelledby="orgs-title">
        <h2 id="orgs-title" className="text-title">Организации · {orgs.length}</h2>
        {orgs.length === 0 ? <p className="text-muted">Пока ни одной.</p> : null}
        <ul className="divide-y divide-line border-y border-line">
          {orgs.map((org) => (
            <li key={org.id} className="space-y-3 py-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="font-display text-lg font-semibold">{org.name}</h3>
                <span className={org.verified_status === 'verified' ? 'text-sm font-semibold text-stay' : org.verified_status === 'blocked' ? 'text-sm font-semibold text-danger' : 'text-sm font-semibold text-warn'}>
                  {STATUS[org.verified_status]}
                </span>
                {org.is_demo ? <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn">ТЕСТ</span> : null}
              </div>
              <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
                <dt className="text-muted">Источник</dt>
                <dd>{org.source}</dd>
                {org.contact_value ? (
                  <>
                    <dt className="text-muted">Контакт</dt>
                    <dd>
                      {org.host_first_name ? `${org.host_first_name}, ` : ''}
                      {org.contact_channel}: {org.contact_value}
                    </dd>
                  </>
                ) : null}
                <dt className="text-muted">Приглашений</dt>
                <dd>{org.opportunities}</dd>
                {org.verified_at ? (
                  <>
                    <dt className="text-muted">Решение</dt>
                    <dd>
                      {org.verified_by}, {dateFmt.format(org.verified_at)}
                    </dd>
                  </>
                ) : null}
              </dl>
              <OrgStatusButtons id={org.id} status={org.verified_status} errors={dict.errors} />
              <OrgCoords id={org.id} lat={org.lat} lng={org.lng} errors={dict.errors} />
              {org.verified_status === 'verified' ? <OrgLoginLink id={org.id} errors={dict.errors} /> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4" aria-labelledby="org-new">
        <h2 id="org-new" className="text-title">Добавить организацию</h2>
        <p className="text-sm text-muted">Только с согласия организации. Без личных телефонов: рабочий канал или Telegram-бот.</p>
        <OrgForm errors={dict.errors} labels={labels} />
      </section>

      <section className="space-y-4" aria-labelledby="opps-title">
        <h2 id="opps-title" className="text-title">Приглашения · {opps.length}</h2>
        {opps.length === 0 ? <p className="text-muted">Пока ни одного.</p> : null}
        <ul className="divide-y divide-line border-y border-line">
          {opps.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">
                  {o.title_ru} {o.is_demo ? <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn">ТЕСТ</span> : null}
                </p>
                <p className="text-sm text-muted">
                  {o.org_name} · {dict.kinds[o.kind as keyof Dictionary['kinds']] ?? o.kind} · {o.starts_at ? dateFmt.format(o.starts_at) : 'время по договорённости'} · мест: {o.capacity}
                </p>
              </div>
              <OppStatusSelect id={o.id} status={o.status} errors={dict.errors} />
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4" aria-labelledby="opp-new">
        <h2 id="opp-new" className="text-title">Добавить приглашение</h2>
        <OppForm errors={dict.errors} labels={labels} orgs={orgs.filter((o) => o.verified_status !== 'blocked').map((o) => ({ id: o.id, name: o.name }))} />
      </section>

      <section className="space-y-4" aria-labelledby="paths-title">
        <h2 id="paths-title" className="text-title">Лестница 1–3–5 · {paths.length}</h2>
        <p className="text-sm text-muted">
          Только со слов реального работодателя: кто сказал и когда. Зарплату не угадываем: если не назвали, оставьте пустой — на сайте будет «нет данных».
        </p>
        {paths.length === 0 ? <p className="text-muted">Пока ни одного.</p> : null}
        <ul className="divide-y divide-line border-y border-line">
          {paths.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">
                  {p.title} {p.isDemo ? <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn">ТЕСТ</span> : null}
                </p>
                <p className="text-sm text-muted">{p.steps.map((s) => `${s.year}: ${s.role}`).join(' · ')}</p>
              </div>
              <CareerPathDelete id={p.id} errors={dict.errors} />
            </li>
          ))}
        </ul>
        <CareerPathForm errors={dict.errors} interests={dict.interests} industries={dict.calc.industries} />
      </section>
    </div>
  )
}

const TARGET = { opportunity: 'Приглашение', org: 'Организация', mentor: 'Наставник' } as const

/** Newest complaints first. «Небезопасно» stands out: the moderator closes the invitation or blocks the organization below. */
function Complaints({ rows, dict }: { rows: ComplaintRow[]; dict: Dictionary }) {
  return (
    <section className="space-y-3" aria-labelledby="complaints-title" data-testid="admin-complaints">
      <h2 id="complaints-title" className="text-title">Жалобы · {rows.length}</h2>
      {rows.length === 0 ? (
        <p className="text-muted">Жалоб нет.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id} className={c.reason === 'unsafe' ? 'rounded-2xl border-2 border-danger p-3' : 'rounded-2xl border border-line p-3'}>
              <p className="font-semibold">
                {dict.complaint.reasons[c.reason]} · {TARGET[c.targetType]} «{c.targetTitle ?? 'удалено'}»{c.isDemo ? ' · тестовые данные' : ''}
              </p>
              <p className="text-sm text-muted">{dateFmt.format(c.createdAt)}</p>
              {c.text ? <p className="whitespace-pre-line text-sm">{c.text}</p> : null}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted">Что делать: закрыть приглашение или заблокировать организацию в списках ниже. Организация не сможет снова открыть приглашение, которое закрыл модератор.</p>
    </section>
  )
}
