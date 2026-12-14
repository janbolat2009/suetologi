import { z } from 'zod'

/**
 * A nickname is only how the host greets you (optional, up to 24 characters).
 * It must not carry a way to reach the teen outside Таңдау (decision 44):
 * - five or more digits would let a phone number in. Digits are counted after NFKC
 *   normalisation and in every script (\p{Nd}), so fullwidth "８７０７…" or Arabic-Indic
 *   digits count the same as 0–9;
 * - "@handle" and messenger or web links (t.me, wa.me, http…) are refused.
 * The same rule for onboarding and booking.
 */
const MAX_DIGITS = 4
const CONTACT_PATTERN = /@|https?:|www\.|t\.me|wa\.me|telegram\.me/iu

export function nicknameAllowed(value: string): boolean {
  const s = value.normalize('NFKC')
  return (s.match(/\p{Nd}/gu)?.length ?? 0) <= MAX_DIGITS && !CONTACT_PATTERN.test(s)
}

export const nicknameSchema = z
  .string()
  .trim()
  .min(1)
  .max(24)
  .refine(nicknameAllowed)
