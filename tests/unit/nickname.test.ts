import { describe, expect, it } from 'vitest'
import { nicknameSchema } from '@/lib/validation/nickname'

const ok = (s: string) => nicknameSchema.safeParse(s).success

describe('nickname keeps contacts out', () => {
  it('accepts plain names and nicknames with a few digits', () => {
    for (const s of ['Арман', 'Әйгерім', 'aigerim_07', 'Ника 2010']) expect(ok(s), s).toBe(true)
  })

  it('refuses five or more digits in any script', () => {
    for (const s of ['87071234567', '8 707 123 45 67', '８７０７１２３４５６７', '٨٧٠٧١٢٣٤٥٦٧', '𝟖𝟕𝟎𝟕𝟏𝟐']) expect(ok(s), s).toBe(false)
  })

  it('refuses messenger handles and links', () => {
    for (const s of ['@aigerim_tg', 'aigerim＠mail', 't.me/aigerim', 'wa.me/7707', 'https://x.kz', 'www.aigerim.kz']) expect(ok(s), s).toBe(false)
  })
})
