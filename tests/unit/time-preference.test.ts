import { expect, it } from 'vitest'
import { canConfirmOriginalTime, isFutureProposal } from '@/lib/booking/time-preference'

it('requires a new proposal when the student asked to change time', () => {
  expect(canConfirmOriginalTime(null)).toBe(true)
  expect(canConfirmOriginalTime('weekend')).toBe(false)
  expect(canConfirmOriginalTime('after_school')).toBe(false)
})

it('only lets the student accept a proposal that is still in the future', () => {
  const now = Date.UTC(2026, 11, 13)
  expect(isFutureProposal(null, now)).toBe(false)
  expect(isFutureProposal(new Date(now), now)).toBe(false)
  expect(isFutureProposal(new Date(now + 1), now)).toBe(true)
})
