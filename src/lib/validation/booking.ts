import { z } from 'zod'
import { nicknameSchema } from '@/lib/validation/nickname'
import { TIME_PREFERENCES } from '@/lib/booking/time-preference'

const nickname = nicknameSchema.optional()

export const bookingCreateSchema = z.object({
  opportunityId: z.uuid(),
  idempotencyKey: z.uuid(),
  nickname,
  timePreference: z.enum(TIME_PREFERENCES).optional(),
  /** Honeypot: a hidden field people never fill. Bots do. */
  website: z.string().max(0).optional(),
})

export const bookingActionSchema = z.object({ action: z.enum(['cancel', 'accept_time']) })

export const complaintSchema = z.object({
  targetType: z.enum(['org', 'opportunity', 'mentor']),
  targetId: z.uuid(),
  reason: z.enum(['unsafe', 'inappropriate', 'fake', 'other']),
  text: z.string().trim().max(1000).optional(),
})
export type ComplaintInput = z.infer<typeof complaintSchema>

const shortText = z
  .string()
  .trim()
  .max(500)
  .transform((v) => (v === '' ? undefined : v))
  .optional()

/** After the meeting: the student says what they learned; the host says if they'd invite again. */
export const feedbackSchema = z.discriminatedUnion('author', [
  z.object({
    author: z.literal('student'),
    bookingId: z.uuid(),
    rating: z.number().int().min(1).max(5),
    learned: shortText,
    liked: shortText,
    barrier: shortText,
  }),
  z.object({
    author: z.literal('org'),
    bookingId: z.uuid(),
    wouldInviteAgain: z.boolean(),
    learned: shortText,
  }),
])
export type FeedbackInput = z.infer<typeof feedbackSchema>
