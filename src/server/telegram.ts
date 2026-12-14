import 'server-only'
import { after } from 'next/server'
import { z } from 'zod'
import ru from '@/i18n/messages/ru.json'
import kk from '@/i18n/messages/kk.json'
import { fill } from '@/i18n/format'
import { formatSlotTime } from '@/lib/format'
import { HttpError } from '@/server/http'
import { orgBookingAction } from '@/server/repos/org'
import {
  bookingNotice,
  chatLang,
  consumeTelegramLink,
  unlinkTelegramChat,
  type BookingNotice,
} from '@/server/repos/telegram'

type Lang = 'kk' | 'ru'
const DICT = { ru, kk }

/** Both the token (to send) and the bot's username (for the t.me link) are needed. */
export function botConfigured(): boolean {
  return !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_BOT_USERNAME
}

export function botUsername(): string | null {
  return process.env.TELEGRAM_BOT_USERNAME ?? null
}

/** One Bot API call. null when the bot is not configured on this deployment. */
export async function tg<T = unknown>(method: string, body: Record<string, unknown>): Promise<T | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return null
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  })
  const data = (await res.json().catch(() => null)) as { ok: boolean; result?: T; description?: string } | null
  // The token is in the URL: never put the URL in an error message.
  if (!data?.ok) throw new Error(`telegram ${method} failed: ${data?.description ?? res.status}`)
  return data.result as T
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export type NotifyEvent = {
  type: 'booking_created' | 'parent_ack' | 'booking_cancelled' | 'time_accepted'
  bookingId: string
}

const HEADLINE = {
  booking_created: 'newBooking',
  parent_ack: 'parentAck',
  booking_cancelled: 'cancelled',
  time_accepted: 'timeAccepted',
} as const

/** Text of a notification. Only what the host sees in the cabinet anyway, minus the answer text. */
export function noticeText(event: NotifyEvent['type'], n: Pick<BookingNotice, 'lang' | 'title' | 'nickname' | 'gradeBand' | 'at' | 'parentAcked'> & Partial<Pick<BookingNotice, 'timePreference'>>): string {
  const d = DICT[n.lang]
  const who = n.nickname ? fill(d.org.studentNick, { nickname: n.nickname, grade: n.gradeBand }) : fill(d.org.student, { grade: n.gradeBand })
  const lines = [
    `<b>${escape(fill(d.bot[HEADLINE[event]], { title: n.title }))}</b>`,
    escape(who),
    n.at ? fill(d.bot.when, { time: formatSlotTime(n.at, n.lang) }) : d.bot.byArrangement,
  ]
  if (event === 'booking_created') {
    if (n.timePreference) lines.push(d.org.timePreference[n.timePreference], d.errors.time_proposal_required)
    lines.push(n.parentAcked ? d.org.parentYes : d.org.parentNo, d.bot.answerInCabinet)
  }
  return lines.join('\n')
}

function cabinetButton(origin: string | undefined, lang: Lang) {
  // Telegram accepts only https links in buttons; local runs go without it.
  return origin?.startsWith('https://') ? [{ text: DICT[lang].bot.openCabinet, url: `${origin}/${lang}/org` }] : null
}

/** Tells the host's Telegram chat about a booking. Never throws into the student's request. */
export async function notify(event: NotifyEvent, origin?: string): Promise<{ sent: boolean; skipped?: 'no_token' | 'no_chat' }> {
  if (!process.env.TELEGRAM_BOT_TOKEN) return { sent: false, skipped: 'no_token' }
  const n = await bookingNotice(event.bookingId)
  if (!n?.chatId) return { sent: false, skipped: 'no_chat' }
  const d = DICT[n.lang]
  const rows: { text: string; callback_data?: string; url?: string }[][] = []
  if (event.type === 'booking_created' && n.status === 'requested') {
    rows.push([
      ...(n.timePreference ? [] : [{ text: d.org.confirm, callback_data: `bk:confirm:${n.bookingId}` }]),
      { text: d.org.decline, callback_data: `bk:decline:${n.bookingId}` },
    ])
  }
  const link = cabinetButton(origin, n.lang)
  if (link) rows.push(link)
  await tg('sendMessage', {
    chat_id: n.chatId,
    text: noticeText(event.type, n),
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...(rows.length ? { reply_markup: { inline_keyboard: rows } } : {}),
  })
  return { sent: true }
}

/** Sends after the response is out, so a slow Telegram never slows a booking down. */
export function notifyLater(event: NotifyEvent, origin?: string): void {
  const run = () =>
    notify(event, origin).catch((error: unknown) => console.error('telegram notify failed:', error instanceof Error ? error.message : error))
  try {
    after(run)
  } catch {
    void run()
  }
}

// --- Team alerts ------------------------------------------------------------------------

const COMPLAINT_REASON = { unsafe: 'небезопасно', inappropriate: 'неуместное поведение или текст', fake: 'похоже на обман', other: 'другое' } as const
const COMPLAINT_TARGET = { opportunity: 'приглашение', org: 'организация', mentor: 'наставник' } as const

/**
 * A complaint pings the team chat (TELEGRAM_TEAM_CHAT_ID, optional). Only the reason and what it is about:
 * the complaint text may contain personal details, so it stays in the admin.
 */
export function complaintAlertLater(c: { reason: keyof typeof COMPLAINT_REASON; targetType: keyof typeof COMPLAINT_TARGET; targetTitle: string; hasText: boolean }): void {
  const chatId = process.env.TELEGRAM_TEAM_CHAT_ID
  if (!chatId || !process.env.TELEGRAM_BOT_TOKEN) return
  const text = [
    `${c.reason === 'unsafe' ? '⚠️ ' : ''}<b>Жалоба: ${COMPLAINT_REASON[c.reason]}</b>`,
    `${COMPLAINT_TARGET[c.targetType]} «${escape(c.targetTitle)}»`,
    c.hasText ? 'Есть комментарий — в админке, раздел «Жалобы».' : 'Подробности — в админке, раздел «Жалобы».',
  ].join('\n')
  const run = () =>
    tg('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }).catch((error: unknown) =>
      console.error('telegram team alert failed:', error instanceof Error ? error.message : error),
    )
  try {
    after(run)
  } catch {
    void run()
  }
}

// --- Incoming updates -------------------------------------------------------------------

const chat = z.object({ id: z.number().int(), type: z.string().max(32) })
const from = z.object({ language_code: z.string().max(16).optional() }).optional()

/** The parts of a Telegram update the bot reads; anything else in it is dropped. */
export const telegramUpdateSchema = z.object({
  update_id: z.number().int(),
  message: z.object({ chat, text: z.string().max(4096).optional(), from }).optional(),
  callback_query: z
    .object({
      id: z.string().max(64),
      data: z.string().max(64).optional(),
      from,
      message: z.object({ message_id: z.number().int(), chat, text: z.string().max(4096).optional() }).optional(),
    })
    .optional(),
})
export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>

const userLang = (code?: string): Lang => (code?.startsWith('kk') ? 'kk' : 'ru')
const say = (chatId: number, text: string) => tg('sendMessage', { chat_id: chatId, text })

export async function handleUpdate(update: TelegramUpdate, origin?: string): Promise<void> {
  if (update.message) return handleMessage(update.message)
  if (update.callback_query) return handleButton(update.callback_query, origin)
}

async function handleMessage(m: NonNullable<TelegramUpdate['message']>): Promise<void> {
  const text = m.text?.trim() ?? ''
  const fallback = userLang(m.from?.language_code)
  const start = /^\/start(?:@\w+)?(?:\s+(\S+))?$/.exec(text)
  if (start) {
    const code = start[1]
    if (!code) return void (await say(m.chat.id, DICT[fallback].bot.hello))
    if (m.chat.type !== 'private') return void (await say(m.chat.id, DICT[fallback].bot.privateOnly))
    const result = await consumeTelegramLink(code, m.chat.id)
    if (result === 'expired') return void (await say(m.chat.id, DICT[fallback].bot.linkExpired))
    if (result === 'blocked') return void (await say(m.chat.id, DICT[fallback].bot.orgBlocked))
    return void (await say(m.chat.id, fill(DICT[result.lang].bot.linked, { name: result.name })))
  }
  if (/^\/stop(?:@\w+)?$/.test(text)) {
    const result = await unlinkTelegramChat(m.chat.id)
    return void (await say(m.chat.id, result ? DICT[result.lang].bot.stopped : DICT[fallback].bot.notLinked))
  }
  const lang = (await chatLang(m.chat.id)) ?? fallback
  await say(m.chat.id, DICT[lang].bot.hello)
}

async function handleButton(q: NonNullable<TelegramUpdate['callback_query']>, origin?: string): Promise<void> {
  const fallback = userLang(q.from?.language_code)
  const match = /^bk:(confirm|decline):([0-9a-f-]{36})$/.exec(q.data ?? '')
  const chat = q.message?.chat
  if (!match || !chat) return void (await tg('answerCallbackQuery', { callback_query_id: q.id }))
  const [, action, bookingId] = match as unknown as [string, 'confirm' | 'decline', string]
  const n = await bookingNotice(bookingId)
  const lang = n?.lang ?? fallback
  const d = DICT[lang].bot
  // Only the chat linked to the organization that owns this booking may answer it.
  if (!n || n.chatId !== chat.id) {
    return void (await tg('answerCallbackQuery', { callback_query_id: q.id, text: n ? d.notLinked : d.fail.not_found, show_alert: true }))
  }
  let done: string
  try {
    await orgBookingAction(n.orgId, bookingId, { action })
    done = action === 'confirm' ? d.done.confirmed : d.done.declined
  } catch (error) {
    const code = error instanceof HttpError ? error.code : 'other'
    const text = code in d.fail ? d.fail[code as keyof typeof d.fail] : d.fail.other
    return void (await tg('answerCallbackQuery', { callback_query_id: q.id, text, show_alert: true }))
  }
  await tg('answerCallbackQuery', { callback_query_id: q.id, text: done })
  const link = cabinetButton(origin, lang)
  await tg('editMessageText', {
    chat_id: chat.id,
    message_id: q.message!.message_id,
    text: `${q.message?.text ?? ''}\n\n${done}`,
    ...(link ? { reply_markup: { inline_keyboard: [link] } } : {}),
  })
}
