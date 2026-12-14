import { z } from 'zod'
import { qualifiesForGroupReview } from '@/lib/group-task'
import { INTERESTS } from '@/lib/catalog/interests'
import { GROUP_FORMATS, OPP_KINDS } from '@/lib/validation/admin'
import { linkTokenSchema } from '@/lib/validation/params'

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? undefined : v))
    .optional()

export const orgLoginSchema = z.object({ token: linkTokenSchema })

/** Host answers on a booking. A new time is only asked for with "propose_time" and must be ahead. */
export const orgBookingActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['confirm', 'decline', 'complete', 'no_show']) }),
  z.object({
    action: z.literal('propose_time'),
    proposedAt: z.iso.datetime({ offset: true }).refine((v) => new Date(v).getTime() > Date.now(), 'past'),
  }),
])
export type OrgBookingAction = z.infer<typeof orgBookingActionSchema>

/**
 * A new invitation from the employer. Safety is not optional: the format is one of the safe ones,
 * the age is 14+, the date is ahead and the host ticks the rules.
 */
export const orgOppCreateSchema = z.object({
  kind: z.enum(OPP_KINDS),
  titleRu: z.string().trim().min(3).max(140),
  titleKk: optionalText(140),
  descriptionRu: optionalText(2000),
  descriptionKk: optionalText(2000),
  publicationId: z.uuid().optional(),
  taskBrief: optionalText(2000),
  groupReview: z.boolean().default(false),
  tags: z.array(z.enum(INTERESTS)).min(1).max(3),
  startsAt: z.iso.datetime({ offset: true }).refine((v) => new Date(v).getTime() > Date.now(), 'past'),
  durationMinutes: z.number().int().min(30).max(480),
  capacity: z.number().int().min(1).max(20),
  locationText: optionalText(200),
  groupFormat: z.enum(GROUP_FORMATS),
  minAge: z.number().int().min(14).max(18),
  safetyAgreed: z.literal(true),
}).refine((v) => v.groupFormat === 'online' || v.groupFormat === 'phone' || !!v.locationText, {
  path: ['locationText'],
  message: 'required',
}).refine((v) => !v.groupReview || qualifiesForGroupReview(v), {
  path: ['groupReview'],
  message: 'group_review_requires_a_task_and_group',
})
export type OrgOppCreate = z.infer<typeof orgOppCreateSchema>

export const orgOppPatchSchema = z.object({ status: z.enum(['published', 'closed']) })
