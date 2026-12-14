import { describe, expect, it } from 'vitest'
import { CATEGORIES, normalizePicked, preparedSummary, type SideValues } from '@/lib/tamyr/analysis'
import { STORIES } from '@/lib/tamyr/stories'
import { answerAt, FEELING_NODES, walkFeelings } from '@/lib/tamyr/feelings'
import ru from '@/i18n/messages/ru.json'
import kk from '@/i18n/messages/kk.json'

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

describe('Tamyr feelings tree', () => {
  it('starts with one open question', () => {
    expect(walkFeelings([])).toEqual({ steps: [{ node: 'close', answer: null }], done: false })
  })

  it('the answer picks the next question', () => {
    expect(walkFeelings([0]).steps.map((s) => s.node)).toEqual(['close', 'closeWho'])
    expect(walkFeelings([2]).steps.map((s) => s.node)).toEqual(['close', 'self'])
  })

  it('reaches a leaf and stops; invalid answers stop the walk', () => {
    const w = walkFeelings([2, 0, 0, 0])
    expect(w.done).toBe(true)
    expect(w.steps.map((s) => s.node)).toEqual(['close', 'self', 'new', 'adult'])
    expect(walkFeelings([7]).steps).toEqual([{ node: 'close', answer: null }])
  })

  it('changing an earlier answer drops what grew below it', () => {
    expect(answerAt([0, 1, 2], 0, 2)).toEqual([2])
  })

  it('every node has a question, three answers, three reflections and both sides in kk and ru', () => {
    for (const dict of [ru, kk]) {
      for (const node of Object.keys(FEELING_NODES) as (keyof typeof FEELING_NODES)[]) {
        expect(dict.tamyr.questions[node].a).toHaveLength(3)
        expect(dict.tamyr.reflect[node]).toHaveLength(3)
        expect(dict.tamyr.sides[node].stay && dict.tamyr.sides[node].go).toBeTruthy()
      }
    }
  })
})
