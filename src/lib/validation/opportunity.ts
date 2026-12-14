import { z } from 'zod'

export const opportunityIdSchema = z.uuid()
export const opportunityLocaleSchema = z.enum(['kk', 'ru']).default('ru')

export function opportunityId(value: unknown): string | undefined {
  return opportunityIdSchema.safeParse(value).data
}
