import { expect, it } from 'vitest'
import { visibleDemandGroups, type DemandGroup } from '@/lib/opportunity-demand'

it('withholds small groups and orders usable demand by count', () => {
  const group = { kind: 'job_shadow', timePreference: 'weekend', interest: 'it', count: 3 } satisfies DemandGroup
  const groups = visibleDemandGroups([
    group,
    { ...group, count: 2, interest: 'service' },
    { ...group, count: 5, interest: 'education' },
  ])
  expect(groups).toEqual([{ ...group, count: 5, interest: 'education' }, group])
})
