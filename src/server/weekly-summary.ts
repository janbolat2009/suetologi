import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { db } from '@/server/db'
import { isOpen, seatsTaken } from '@/server/repos/fragments'
import { tg } from '@/server/telegram'
import { formatSlotTime } from '@/lib/format'

export type OrgSummary = {
  orgId: string
  /** bigint comes back as a string; Telegram takes either. */
  chatId: string
  lang: 'kk' | 'ru'
  openSeats: number
  waiting: number
  nearest: Date | null
}

/**
 * One row per real organization with a linked Telegram chat. Test organizations never get
 * messages (decision 103: test and real never mix).
 */
export async function listWeeklySummaries(): Promise<OrgSummary[]> {
  return db()<OrgSummary[]>`
    select g.id as "orgId", g.telegram_chat_id as "chatId", coalesce(g.telegram_lang, 'ru') as lang,
           coalesce((select sum(greatest(o.capacity - ${seatsTaken()}, 0))::int
                     from opportunities o left join mentors m on false
                     where o.org_id = g.id and ${isOpen()}), 0) as "openSeats",
           (select count(*)::int from bookings b join opportunities o on o.id = b.opportunity_id
             where o.org_id = g.id and b.status = 'requested') as waiting,
           least(
             (select min(o.starts_at) from opportunities o
               where o.org_id = g.id and o.status = 'published' and o.starts_at > now()),
             (select min(b.proposed_at) from bookings b join opportunities o on o.id = b.opportunity_id
               where o.org_id = g.id and b.status = 'confirmed' and b.proposed_at > now())
           ) as nearest
    from orgs g
    where g.telegram_chat_id is not null and not g.is_demo
    order by g.id`
}

const TEXT = {
  ru: {
    title: 'Таңдау: сводка за неделю',
    seats: 'Свободных мест в приглашениях: {n}',
    waiting: 'Заявок ждут Вашего ответа: {n}',
    nearest: 'Ближайшая встреча: {at}',
    noDate: 'Ближайшая встреча: дата не назначена',
  },
  kk: {
    title: 'Таңдау: апталық шолу',
    seats: 'Шақырулардағы бос орын: {n}',
    waiting: 'Сіздің жауабыңызды күтіп тұрған өтінім: {n}',
    nearest: 'Ең жақын кездесу: {at}',
    noDate: 'Ең жақын кездесу: күні белгіленбеген',
  },
}

/** The message, or null when there is nothing to say (no seats, no requests, no dates). */
export function summaryText(s: Pick<OrgSummary, 'lang' | 'openSeats' | 'waiting' | 'nearest'>): string | null {
  if (s.openSeats === 0 && s.waiting === 0 && !s.nearest) return null
  const t = TEXT[s.lang]
  return [
    t.title,
    t.seats.replace('{n}', String(s.openSeats)),
    t.waiting.replace('{n}', String(s.waiting)),
    s.nearest ? t.nearest.replace('{at}', formatSlotTime(s.nearest, s.lang)) : t.noDate,
  ].join('\n')
}

/** Sends the weekly summary. One failed chat does not stop the others. */
export async function sendWeeklySummaries(): Promise<{ sent: number; skipped: number; failed: number }> {
  const result = { sent: 0, skipped: 0, failed: 0 }
  for (const s of await listWeeklySummaries()) {
    const text = summaryText(s)
    if (!text) {
      result.skipped++
      continue
    }
    try {
      await tg('sendMessage', { chat_id: s.chatId, text, link_preview_options: { is_disabled: true } })
      result.sent++
    } catch {
      result.failed++
    }
  }
  return result
}

/** Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". No secret configured: nobody gets in. */
export function cronAuthorized(header: string | null, secret = process.env.CRON_SECRET): boolean {
  if (!secret || !header) return false
  const a = Buffer.from(header)
  const b = Buffer.from(`Bearer ${secret}`)
  return a.length === b.length && timingSafeEqual(a, b)
}
