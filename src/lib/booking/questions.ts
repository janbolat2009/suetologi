import { z } from 'zod'

/**
 * Ready questions a student can take to a meeting (hypothesis 2: it is awkward to write or
 * call an adult yourself). Fixed templates, no AI at runtime, no claims about professions:
 * only questions. Adults are addressed as «Вы» / «Сіз». Free text from a student is never taken.
 */
type Q = { ru: string; kk: string }

const COMMON = {
  day: { ru: 'Как проходит Ваш обычный рабочий день?', kk: 'Сіздің әдеттегі жұмыс күніңіз қалай өтеді?' },
  start: { ru: 'С чего Вы начинали после школы?', kk: 'Мектептен кейін неден бастадыңыз?' },
  study: { ru: 'Что стоит учить уже в школе, чтобы работать здесь?', kk: 'Осында жұмыс істеу үшін мектепте не оқыған жөн?' },
  city: { ru: 'Почему Вы работаете в Темиртау?', kk: 'Неге Теміртауда жұмыс істейсіз?' },
  again: { ru: 'Можно ли прийти ещё раз или попробовать небольшую задачу?', kk: 'Тағы келуге немесе шағын тапсырманы байқап көруге бола ма?' },
} satisfies Record<string, Q>

const BY_KIND = {
  job_shadow: { hard: { ru: 'Что в этой работе самое трудное?', kk: 'Бұл жұмыстың ең қиын жері не?' } },
  micro_task: { check: { ru: 'Как Вы поймёте, что задача сделана хорошо?', kk: 'Тапсырманың жақсы орындалғанын қалай білесіз?' } },
  excursion: { roles: { ru: 'Какие ещё профессии здесь есть, кроме тех, что мы видим?', kk: 'Мұнда біз көріп тұрғаннан басқа қандай мамандықтар бар?' } },
  mentor_call: { back: { ru: 'Почему Вы остались или вернулись?', kk: 'Неге қалдыңыз немесе қайтып келдіңіз?' } },
  volunteer: { help: { ru: 'В чём волонтёры помогают больше всего?', kk: 'Еріктілер ең көп немен көмектеседі?' } },
} satisfies Record<string, Record<string, Q>>

const ALL: Record<string, Q> = { ...COMMON, ...Object.assign({}, ...Object.values(BY_KIND)) }

export const QUESTION_IDS = Object.keys(ALL) as [string, ...string[]]
export const MAX_QUESTIONS = 3

/** Question ids that fit this kind of invitation, kind-specific first. Unknown kind: only common ones. */
export function questionsFor(kind: string): string[] {
  const own = Object.keys((BY_KIND as Record<string, Record<string, Q>>)[kind] ?? {})
  return [...own, ...Object.keys(COMMON)]
}

/** Text of a question; unknown ids (e.g. a template removed later) are skipped by the caller. */
export function questionText(id: string, locale: 'kk' | 'ru'): string | null {
  return ALL[id]?.[locale] ?? null
}

/** Up to 3 different ids from the white list. Whether they fit the invitation is checked on the server. */
export const questionIdsSchema = z.object({
  questionIds: z
    .array(z.enum(QUESTION_IDS))
    .max(MAX_QUESTIONS)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'duplicate' }),
})
