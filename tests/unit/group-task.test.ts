import { expect, it } from 'vitest'
import { qualifiesForGroupReview } from '@/lib/group-task'

it('requires a practical task and group meeting with more than one seat', () => {
  const details = { kind: 'micro_task', groupFormat: 'group', capacity: 2, taskBrief: 'Example task' }
  expect(qualifiesForGroupReview(details)).toBe(true)
  expect(qualifiesForGroupReview({ ...details, capacity: 1 })).toBe(false)
  expect(qualifiesForGroupReview({ ...details, taskBrief: ' ' })).toBe(false)
  expect(qualifiesForGroupReview({ ...details, groupFormat: 'phone' })).toBe(false)
  expect(qualifiesForGroupReview({ ...details, kind: 'job_shadow' })).toBe(false)
})
