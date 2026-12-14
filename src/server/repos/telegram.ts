import 'server-only'
import type { TimePreference } from '@/lib/booking/time-preference'
import { db } from '@/server/db'
import { hashSecret, randomToken } from '@/server/crypto'

const LINK_TTL = '1 hour'

/** A one-time start code for t.me/<bot>?start=<code>. Kept only as HMAC; a new one replaces the old. */
export async function createTelegramLink(orgId: string, lang: 'kk' | 'ru'): Promise<string> {
  const code = randomToken().slice(0, 32)
  await db().begin(async (tx) => {
    await tx`delete from telegram_links where org_id = ${orgId}`
    await tx`insert into telegram_links (code, org_id, lang, expires_at)
             values (${hashSecret(code)}, ${orgId}, ${lang}, now() + ${LINK_TTL}::interval)`
  })
  return code
}

/** Links the chat to the organization the code was made for. The code works once. */
export async function consumeTelegramLink(
  code: string,
  chatId: number,
): Promise<{ name: string; lang: 'kk' | 'ru' } | 'expired' | 'blocked'> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return 'expired'
  return db().begin(async (tx) => {
    const [link] = await tx<{ org_id: string; lang: 'kk' | 'ru' }[]>`
      delete from telegram_links where code = ${hashSecret(code)} and expires_at > now() returning org_id, lang`
    if (!link) return 'expired' as const
    const [org] = await tx<{ name: string }[]>`
      update orgs set telegram_chat_id = ${chatId}, telegram_lang = ${link.lang}
      where id = ${link.org_id} and verified_status = 'verified' returning name`
    if (!org) return 'blocked' as const
    await tx`insert into audit_log (actor, action, target) values (${`org:${link.org_id}`}, 'telegram.link', ${`org:${link.org_id}`})`
    return { name: org.name, lang: link.lang }
  })
}

/** /stop from the chat: every organization linked to it stops sending there. */
export async function unlinkTelegramChat(chatId: number): Promise<{ lang: 'kk' | 'ru' } | null> {
  const rows = await db()<{ lang: 'kk' | 'ru' | null }[]>`
    update orgs set telegram_chat_id = null where telegram_chat_id = ${chatId} returning telegram_lang as lang`
  return rows.length ? { lang: rows[0]!.lang ?? 'ru' } : null
}

export async function unlinkTelegramOrg(orgId: string): Promise<void> {
  await db()`update orgs set telegram_chat_id = null where id = ${orgId}`
  await db()`delete from telegram_links where org_id = ${orgId}`
}

/** Language of the chat for replies that are not about one organization. */
export async function chatLang(chatId: number): Promise<'kk' | 'ru' | null> {
  const [row] = await db()<{ lang: 'kk' | 'ru' | null }[]>`
    select telegram_lang as lang from orgs where telegram_chat_id = ${chatId} limit 1`
  return row ? (row.lang ?? 'ru') : null
}

export type BookingNotice = {
  bookingId: string
  orgId: string
  chatId: number | null
  lang: 'kk' | 'ru'
  title: string
  nickname: string | null
  gradeBand: string
  at: Date | null
  timePreference: TimePreference | null
  parentAcked: boolean
  status: string
}

/** What a notification may say about a booking: no answer text, nothing else about the student. */
export async function bookingNotice(bookingId: string): Promise<BookingNotice | null> {
  const [row] = await db()<BookingNotice[]>`
    select b.id as "bookingId", g.id as "orgId", g.telegram_chat_id::float8 as "chatId", coalesce(g.telegram_lang, 'ru') as lang,
           case when g.telegram_lang = 'kk' then coalesce(o.title_kk, o.title_ru) else o.title_ru end as title,
           b.nickname, s.grade_band as "gradeBand", coalesce(b.proposed_at, case when b.time_preference is null then o.starts_at end) as at,
           b.time_preference as "timePreference",
           b.parent_ack_at is not null as "parentAcked", b.status::text as status
    from bookings b
    join opportunities o on o.id = b.opportunity_id
    join orgs g on g.id = o.org_id and g.verified_status = 'verified'
    join student_sessions s on s.id = b.session_id
    where b.id = ${bookingId}`
  return row ?? null
}

/** Telegram retries a webhook until it gets 200: the same update is handled once. */
export async function claimUpdate(updateId: number): Promise<boolean> {
  const rows = await db()`insert into telegram_updates (update_id) values (${updateId}) on conflict do nothing returning update_id`
  return rows.length > 0
}

export async function releaseUpdate(updateId: number): Promise<void> {
  await db()`delete from telegram_updates where update_id = ${updateId}`
}
