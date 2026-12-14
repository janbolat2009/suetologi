import { z } from 'zod'
import { INTERESTS } from '@/lib/catalog/interests'
import { OPP_KINDS } from '@/lib/catalog/opportunities'
import { DEMAND_TIMES } from '@/lib/opportunity-demand'

export const demandSchema = z.strictObject({
  requestId: z.uuid(),
  interest: z.enum(INTERESTS),
  kind: z.enum(OPP_KINDS),
  timePreference: z.enum(DEMAND_TIMES),
})
export type DemandInput = z.infer<typeof demandSchema>
