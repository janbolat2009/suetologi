import { NextResponse, type NextRequest } from 'next/server'
import { handle } from '@/server/http'
import { requireActor } from '@/server/auth'
import { listOpportunityDemand } from '@/server/repos/opportunity-demand'

export const GET = handle(async (request: NextRequest) => {
  await requireActor(request, ['admin'])
  return NextResponse.json({ groups: await listOpportunityDemand() }, { headers: { 'cache-control': 'private, no-store' } })
})
