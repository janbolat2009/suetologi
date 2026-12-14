import { z } from 'zod'
import { INTERESTS } from '@/lib/catalog/interests'
import { KZ_BOUNDS } from '@/lib/geo'

import { OPP_KINDS } from '@/lib/catalog/opportunities'

export { OPP_KINDS }
export const ORG_KINDS = ['business', 'school', 'college', 'university', 'clinic', 'ngo', 'government', 'other'] as const
export const GROUP_FORMATS = ['group', 'public_place', 'online', 'phone'] as const

const text = (max: number) => z.string().trim().max(max).optional()
/** A point on the map; null clears it. Only inside Kazakhstan. */
const lat = z.number().min(KZ_BOUNDS.lat.min).max(KZ_BOUNDS.lat.max).nullable().optional()
const lng = z.number().min(KZ_BOUNDS.lng.min).max(KZ_BOUNDS.lng.max).nullable().optional()

export const loginSchema = z.object({ password: z.string().min(1).max(200) })

const orgFields = {
  name: z.string().trim().min(2).max(120),
  kind: z.enum(ORG_KINDS),
  descriptionRu: text(1000),
  descriptionKk: text(1000),
  addressText: text(200),
  lat,
  lng,
  tags: z.array(z.enum(INTERESTS)).max(INTERESTS.length).default([]),
  safeFormats: z.array(z.enum(OPP_KINDS)).max(OPP_KINDS.length).default([]),
  acceptsTeens: z.boolean().default(true),
  hostFirstName: text(40),
  contactChannel: z.enum(['phone', 'telegram', 'whatsapp', 'email', 'site']).optional(),
  contactValue: text(120),
  complaintChannel: text(200),
  /** Where the organization came from: who called, when, what they agreed to. Required. */
  source: z.string().trim().min(2).max(200),
  sourceNote: text(500),
}

export const orgCreateSchema = z.object({ ...orgFields, isDemo: z.boolean().optional() })
export type OrgCreate = z.infer<typeof orgCreateSchema>

/** Partial update: no defaults here, so a missing field is left as it is. */
export const orgPatchSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    kind: z.enum(ORG_KINDS).optional(),
    descriptionRu: text(1000),
    descriptionKk: text(1000),
    addressText: text(200),
    lat,
    lng,
    tags: z.array(z.enum(INTERESTS)).max(INTERESTS.length).optional(),
    safeFormats: z.array(z.enum(OPP_KINDS)).max(OPP_KINDS.length).optional(),
    acceptsTeens: z.boolean().optional(),
    hostFirstName: text(40),
    contactChannel: z.enum(['phone', 'telegram', 'whatsapp', 'email', 'site']).optional(),
    contactValue: text(120),
    complaintChannel: text(200),
    source: z.string().trim().min(2).max(200).optional(),
    sourceNote: text(500),
    verifiedStatus: z.enum(['pending', 'verified', 'blocked']).optional(),
    verificationNote: text(500),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined))
export type OrgPatch = z.infer<typeof orgPatchSchema>

export const oppCreateSchema = z.object({
  orgId: z.uuid(),
  kind: z.enum(OPP_KINDS),
  titleRu: z.string().trim().min(3).max(140),
  titleKk: text(140),
  descriptionRu: text(2000),
  descriptionKk: text(2000),
  taskBrief: text(2000),
  tags: z.array(z.enum(INTERESTS)).max(INTERESTS.length).default([]),
  startsAt: z.iso.datetime({ offset: true }).optional(),
  durationMinutes: z.number().int().min(15).max(1200),
  capacity: z.number().int().min(1).max(50),
  locationText: text(200),
  groupFormat: z.enum(GROUP_FORMATS),
  minAge: z.number().int().min(14).max(18).default(14),
})
export type OppCreate = z.infer<typeof oppCreateSchema>

export const oppPatchSchema = z.object({ status: z.enum(['draft', 'published', 'closed']) })
