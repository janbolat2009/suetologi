import { describe, expect, it } from 'vitest'
import { matchConditions } from '@/lib/match/match'
import type { PlaceSnapshot, SnapshotOpportunity } from '@/lib/match/types'

const now = new Date('2026-12-13T05:00:00Z')
const day = 24 * 3600 * 1000
const src = { name: 'Тестовый источник', url: 'https://example.org' }

function opp(over: Partial<SnapshotOpportunity> = {}): SnapshotOpportunity {
  return {
    id: over.id ?? 'o1',
    title: 'Полдня с разработчиком',
    hostName: 'IT-студия',
    kind: 'job_shadow',
    tags: ['it'],
    startsAt: new Date(now.getTime() + 3 * day),
    capacity: 3,
    taken: 0,
    hostStatus: 'verified',
    isDemo: false,
    ...over,
  }
}

const empty: PlaceSnapshot = { opportunities: [], orgs: [], mentors: [], careerSteps: [], costs: [], avgSalary: null }

describe('matchConditions', () => {
  it('field: an open invitation with the student interest makes it "have", with the invitation as evidence', () => {
    const r = matchConditions({ conditions: [{ id: 'field', importance: 3 }], interests: ['it'], data: { ...empty, opportunities: [opp()] }, now })
    const v = r.verdicts[0]!
    expect(v.status).toBe('have')
    expect(v.evidence.map((e) => e.id)).toEqual(['o1'])
    expect(v.reason).toEqual({ key: 'field_have', params: { count: 1, host: 'IT-студия' } })
  })

  it('salary_from above the best known salary is "missing" and names the closest profession', () => {
    const data: PlaceSnapshot = {
      ...empty,
      careerSteps: [
        { id: 'c1', role: 'Тестировщик', tags: ['it'], salaryMin: 250_000, salaryMax: 350_000, isDemo: false, source: src },
        { id: 'c2', role: 'Стажёр', tags: ['it'], salaryMin: 150_000, salaryMax: 200_000, isDemo: false, source: src },
      ],
    }
    const v = matchConditions({ conditions: [{ id: 'salary_from', importance: 2, param: 400_000 }], interests: ['it'], data, now }).verdicts[0]!
    expect(v.status).toBe('missing')
    expect(v.reason).toEqual({ key: 'salary_missing', params: { want: 400_000, role: 'Тестировщик', max: 350_000 } })
  })

  it('salary_from without data by profession is "unknown" and falls back to the city average when known', () => {
    const data = { ...empty, avgSalary: { value: 371_118, period: 'III кв. 2024', source: src } }
    const v = matchConditions({ conditions: [{ id: 'salary_from', importance: 2, param: 300_000 }], interests: ['it'], data, now }).verdicts[0]!
    expect(v.status).toBe('unknown')
    expect(v.reason).toEqual({ key: 'salary_avg', params: { want: 300_000, avg: 371_118, period: 'III кв. 2024' } })
    expect(v.evidence[0]?.source?.name).toBe('Тестовый источник')
  })

  it('community is always "unknown": the app cannot know it, the student checks it', () => {
    const v = matchConditions({ conditions: [{ id: 'community', importance: 1 }], interests: ['it'], data: { ...empty, opportunities: [opp()] }, now }).verdicts[0]!
    expect(v.status).toBe('unknown')
    expect(v.reason.key).toBe('community_self')
  })

  it('a blocked or unchecked host is in neither evidence nor today; past and full invitations are left out', () => {
    const data: PlaceSnapshot = {
      ...empty,
      opportunities: [
        opp({ id: 'blocked', hostStatus: 'blocked' }),
        opp({ id: 'pending', hostStatus: 'pending' }),
        opp({ id: 'past', startsAt: new Date(now.getTime() - day) }),
        opp({ id: 'full', taken: 3 }),
      ],
      orgs: [{ id: 'g1', name: 'Заблокированная', kind: 'business', tags: ['it'], status: 'blocked', isDemo: false }],
    }
    const r = matchConditions({ conditions: [{ id: 'field', importance: 3 }, { id: 'try_first', importance: 2 }], interests: ['it'], data, now })
    expect(r.verdicts.flatMap((v) => v.evidence)).toEqual([])
    // No checked host at all: the catalog is empty, so the app says it does not know rather than "not here".
    expect(r.verdicts.map((v) => v.status)).toEqual(['unknown', 'unknown'])
    expect(r.today).toEqual([])
  })

  it('an empty catalog is "not checked yet", not "missing"; with one checked host a gap is "missing" again', () => {
    const conditions = [{ id: 'field' as const, importance: 3 as const }, { id: 'try_first' as const, importance: 2 as const }, { id: 'mentor' as const, importance: 2 as const }]
    const none = matchConditions({ conditions, interests: ['law'], data: empty, now })
    expect(none.verdicts.map((v) => [v.status, v.reason.key])).toEqual([['unknown', 'catalog_empty'], ['unknown', 'catalog_empty'], ['unknown', 'catalog_empty']])
    const oneHost: PlaceSnapshot = { ...empty, orgs: [{ id: 'g1', name: 'Аптека', kind: 'business', tags: ['medicine'], status: 'verified', isDemo: false }] }
    const some = matchConditions({ conditions, interests: ['law'], data: oneHost, now })
    expect(some.verdicts.map((v) => v.status)).toEqual(['missing', 'missing', 'missing'])
  })

  it('an empty place gives only missing/unknown verdicts and no picks, without throwing', () => {
    const conditions = (['field', 'salary_from', 'try_first', 'mentor', 'study_nearby', 'housing', 'community'] as const).map((id) => ({ id, importance: 2 as const }))
    const r = matchConditions({ conditions, interests: ['law'], data: empty, now })
    expect(r.verdicts.every((v) => v.status !== 'have')).toBe(true)
    expect(r.today).toEqual([])
    expect(r.coverage).toEqual({ have: 0, total: 7, weighted: 0 })
  })

  it('weighted coverage counts importance: three "very important" met and one missing gives 0.75', () => {
    const data: PlaceSnapshot = {
      ...empty,
      opportunities: [opp()],
      mentors: [{ id: 'm1', name: 'Айгерим', profession: 'Разработчик', tags: ['it'], isDemo: false }],
      costs: [{ id: 'k1', item: 'rent_1room', min: 80_000, max: 120_000, isDemo: false, source: src }],
    }
    const r = matchConditions({
      conditions: [
        { id: 'field', importance: 3 },
        { id: 'mentor', importance: 3 },
        { id: 'housing', importance: 3 },
        { id: 'study_nearby', importance: 3 },
      ],
      interests: ['it'],
      data,
      now,
    })
    expect(r.coverage).toEqual({ have: 3, total: 4, weighted: 0.75 })
  })

  it('today: up to three picks, matching interests first, then sooner, demo after real on a tie', () => {
    const data: PlaceSnapshot = {
      ...empty,
      opportunities: [
        opp({ id: 'far-it', startsAt: new Date(now.getTime() + 30 * day) }),
        opp({ id: 'soon-it-demo', isDemo: true }),
        opp({ id: 'soon-it', startsAt: new Date(now.getTime() + 5 * day) }),
        opp({ id: 'soon-med', tags: ['medicine'] }),
        opp({ id: 'soon-it-2', startsAt: new Date(now.getTime() + 7 * day) }),
      ],
    }
    const r = matchConditions({ conditions: [{ id: 'field', importance: 3 }], interests: ['it'], data, now })
    expect(r.today.map((t) => t.opportunityId)).toEqual(['soon-it', 'soon-it-2', 'soon-it-demo'])
    expect(r.today[0]!.reasons.map((x) => x.key)).toEqual(['today_tags', 'today_soon'])
  })
})
