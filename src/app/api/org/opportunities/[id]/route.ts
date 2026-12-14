import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { handle, HttpError, readJson } from '@/server/http'
import { requireActor } from '@/server/auth'
import { getOrgOpportunityTemplate, setOrgOpportunityStatus } from '@/server/repos/org'
import { orgOppPatchSchema } from '@/lib/validation/org'

export const GET = handle(async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireActor(request, ['org'])
  if (actor.role !== 'org') throw new HttpError(403, 'forbidden')
  const { id } = await params
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, 'not_found')
  const template = await getOrgOpportunityTemplate(actor.orgId, id)
  if (!template) throw new HttpError(404, 'not_found')
  return NextResponse.json({ template })
})

/** Close an invitation (or open it again). Only the organization's own. */
export const PATCH = handle(async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireActor(request, ['org'])
  if (actor.role !== 'org') throw new HttpError(403, 'forbidden')
  const { id } = await params
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, 'not_found')
  const { status } = await readJson(request, orgOppPatchSchema)
  await setOrgOpportunityStatus(actor.orgId, id, status)
  return NextResponse.json({ status })
})
