import { expect, it } from 'vitest'
import { canRepeatOpportunity, templateInterests } from '@/lib/repeat-opportunity'

it('offers a finished slot or a completed undated meeting, and excludes drafts and future visits', () => {
  const now = Date.UTC(2026, 11, 13)
  const slot = { status: 'published', completed: false, startsAt: new Date(now - 1) }
  expect(canRepeatOpportunity(slot, now)).toBe(true)
  expect(canRepeatOpportunity({ ...slot, status: 'draft' }, now)).toBe(false)
  expect(canRepeatOpportunity({ ...slot, startsAt: new Date(now + 1) }, now)).toBe(false)
  expect(canRepeatOpportunity({ ...slot, startsAt: null }, now)).toBe(false)
  expect(canRepeatOpportunity({ ...slot, startsAt: null, completed: true }, now)).toBe(true)
  expect(templateInterests(['it', 'it', 'unknown'])).toEqual(['it'])
})
