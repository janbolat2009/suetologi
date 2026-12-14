import { describe, expect, it } from 'vitest'
import { CATEGORIES, normalizePicked, preparedSummary, type SideValues } from '@/lib/tamyr/analysis'
import { STORIES } from '@/lib/tamyr/stories'

const empty: SideValues = { salary: null, start: null, rent: null, food: null, transport: null, costs: null, leftover: null }
const values = {
  stay: { ...empty, salary: '390 294 ₸', rent: '153 300–204 400 ₸', leftover: '134 598–196 656 ₸' },
  go: { ...empty, salary: '754 825 ₸', rent: '188 430–251 240 ₸' },
}

describe('Tamyr prepared summary', () => {
  it('offers 10–15 categories', () => {
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(10)
    expect(CATEGORIES.length).toBeLessThanOrEqual(15)
  })

  it('is null until something is picked', () => {
    expect(preparedSummary([], values)).toBeNull()
  })

  it('counts known figures per side and never invents a missing one', () => {
    const s = preparedSummary(['leftover', 'salary', 'start', 'study'], values)!
    expect(s.stay).toMatchObject({ known: 2, total: 3, leftover: { picked: true, value: '134 598–196 656 ₸' }, checks: ['study'] })
    expect(s.go).toMatchObject({ known: 1, total: 3, leftover: { picked: true, value: null }, checks: ['study'] })
  })

  it('treats both sides the same way: same totals, same checks', () => {
    const s = preparedSummary(['career', 'rent', 'mentor'], values)!
    expect(s.stay.total).toBe(s.go.total)
    expect(s.stay.checks).toEqual(s.go.checks)
  })

  it('drops unknown ids and keeps the fixed order', () => {
    expect(normalizePicked(['tryWork', 'x', 'salary', 'salary'])).toEqual(['salary', 'tryWork'])
  })

  it('ships no stories until the team adds real ones with consent', () => {
    expect(STORIES.every((s) => s.consent === true)).toBe(true)
  })
})
