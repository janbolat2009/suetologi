import {
  DEFAULT_SALARY,
  type ChosenCondition,
  type Evidence,
  type MatchInput,
  type MatchResult,
  type PlaceSnapshot,
  type Reason,
  type SnapshotOpportunity,
  type TodayPick,
  type Verdict,
} from './types'

const DAY = 24 * 3600 * 1000
const SOON_DAYS = 14
const TRY_KINDS = new Set(['job_shadow', 'micro_task', 'excursion'])
const STUDY_KINDS = new Set(['college', 'university'])
const MAX_EVIDENCE = 3

const overlaps = (a: string[], b: Set<string>) => a.some((t) => b.has(t))
const r = (key: string, params: Reason['params'] = {}): Reason => ({ key, params })

/** Invitations a student could actually book: checked host, not past, seats left. */
export function bookable(opportunities: SnapshotOpportunity[], now: Date): SnapshotOpportunity[] {
  return opportunities.filter(
    (o) => o.hostStatus === 'verified' && (o.startsAt === null || o.startsAt > now) && o.taken < o.capacity,
  )
}

const oppEvidence = (o: SnapshotOpportunity): Evidence => ({ kind: 'opportunity', id: o.id, title: o.title, isDemo: o.isDemo })

/**
 * Compares what the student needs to return with what the place really has.
 * "missing" means the app knows it is not there; "unknown" means there is no data,
 * and the reason says so. Never invents a "have".
 */
export function matchConditions({ conditions, interests, data, now }: MatchInput): MatchResult {
  const open = bookable(data.opportunities, now)
  const tags = new Set(interests)
  // No checked organization at all yet: "not in the catalog" would read as "not in the city", so say we do not know.
  const catalogEmpty = open.length === 0 && data.mentors.length === 0 && !data.orgs.some((g) => g.status === 'verified')
  const verdicts = conditions.map((c) => judge(c, tags, open, data, catalogEmpty))

  const totalWeight = conditions.reduce((s, c) => s + c.importance, 0)
  const haveWeight = verdicts.reduce((s, v) => s + (v.status === 'have' ? v.importance : 0), 0)
  const coverage = {
    have: verdicts.filter((v) => v.status === 'have').length,
    total: verdicts.length,
    weighted: totalWeight === 0 ? 0 : Math.round((haveWeight / totalWeight) * 100) / 100,
  }
  return { verdicts, coverage, today: pickToday(open, tags, now) }
}

function judge(c: ChosenCondition, tags: Set<string>, open: SnapshotOpportunity[], data: PlaceSnapshot, catalogEmpty: boolean): Verdict {
  const v = (status: Verdict['status'], reason: Reason, evidence: Evidence[] = []): Verdict => ({
    conditionId: c.id,
    importance: c.importance,
    status,
    reason,
    evidence: evidence.slice(0, MAX_EVIDENCE),
  })

  if (catalogEmpty && (c.id === 'field' || c.id === 'try_first' || c.id === 'mentor')) return v('unknown', r('catalog_empty'))

  switch (c.id) {
    case 'field': {
      const opps = open.filter((o) => overlaps(o.tags, tags))
      if (opps.length) return v('have', r('field_have', { count: opps.length, host: opps[0]!.hostName }), opps.map(oppEvidence))
      const orgs = data.orgs.filter((g) => g.status === 'verified' && overlaps(g.tags, tags))
      if (orgs.length)
        return v('have', r('field_orgs', { count: orgs.length }), orgs.map((g) => ({ kind: 'org', id: g.id, title: g.name, isDemo: g.isDemo })))
      return v('missing', r('field_missing'))
    }
    case 'salary_from': {
      const want = c.param ?? DEFAULT_SALARY
      const steps = data.careerSteps.filter((s) => s.salaryMax !== null && overlaps(s.tags, tags))
      const career = (s: (typeof steps)[number]): Evidence => ({ kind: 'career', id: s.id, title: s.role, isDemo: s.isDemo, source: s.source })
      const enough = steps.filter((s) => s.salaryMax! >= want)
      if (enough.length) return v('have', r('salary_have', { want, role: enough[0]!.role, max: enough[0]!.salaryMax! }), enough.map(career))
      if (steps.length) {
        const best = steps.reduce((a, b) => (b.salaryMax! > a.salaryMax! ? b : a))
        return v('missing', r('salary_missing', { want, role: best.role, max: best.salaryMax! }), [career(best)])
      }
      if (data.avgSalary) {
        const { value, period, source } = data.avgSalary
        return v('unknown', r('salary_avg', { want, avg: value, period }), [{ kind: 'cost', id: 'avg_salary', title: source.name, isDemo: false, source }])
      }
      return v('unknown', r('salary_nodata', { want }))
    }
    case 'try_first': {
      const opps = open.filter((o) => TRY_KINDS.has(o.kind))
      return opps.length ? v('have', r('try_have', { count: opps.length }), opps.map(oppEvidence)) : v('missing', r('try_missing'))
    }
    case 'mentor': {
      const mentors = [...data.mentors].sort((a, b) => Number(overlaps(b.tags, tags)) - Number(overlaps(a.tags, tags)))
      if (mentors.length)
        return v('have', r('mentor_have', { count: mentors.length, profession: mentors[0]!.profession }), mentors.map((m) => ({ kind: 'mentor', id: m.id, title: `${m.name}, ${m.profession}`, isDemo: m.isDemo })))
      const calls = open.filter((o) => o.kind === 'mentor_call')
      if (calls.length) return v('have', r('mentor_calls', { count: calls.length }), calls.map(oppEvidence))
      return v('missing', r('mentor_missing'))
    }
    case 'study_nearby': {
      const orgs = data.orgs.filter((g) => g.status === 'verified' && STUDY_KINDS.has(g.kind))
      // Not in the catalog is not the same as not in the city: say we do not know.
      return orgs.length
        ? v('have', r('study_have', { count: orgs.length }), orgs.map((g) => ({ kind: 'org', id: g.id, title: g.name, isDemo: g.isDemo })))
        : v('unknown', r('study_nodata'))
    }
    case 'housing': {
      const rent = data.costs.find((k) => k.item === 'rent_1room')
      return rent
        ? v('have', r('housing_have', { min: rent.min, max: rent.max }), [{ kind: 'cost', id: rent.id, title: rent.source.name, isDemo: rent.isDemo, source: rent.source }])
        : v('unknown', r('housing_nodata'))
    }
    case 'community':
      return v('unknown', r('community_self'))
  }
}

/** score = 3·(matching interests) + 2·(starts within 14 days) − 0.5·(test data); ties: sooner first. */
function pickToday(open: SnapshotOpportunity[], tags: Set<string>, now: Date): TodayPick[] {
  return open
    .map((o) => {
      const matched = o.tags.filter((t) => tags.has(t))
      const days = o.startsAt ? Math.ceil((o.startsAt.getTime() - now.getTime()) / DAY) : null
      const soon = days !== null && days <= SOON_DAYS
      const reasons: Reason[] = []
      if (matched.length) reasons.push(r('today_tags', { tags: matched.join(',') }))
      if (soon) reasons.push(r('today_soon', { days: days! }))
      const score = 3 * matched.length + (soon ? 2 : 0) - (o.isDemo ? 0.5 : 0)
      return { opportunityId: o.id, title: o.title, hostName: o.hostName, isDemo: o.isDemo, startsAt: o.startsAt, score, reasons }
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || (a.startsAt?.getTime() ?? Infinity) - (b.startsAt?.getTime() ?? Infinity))
    .slice(0, 3)
}
