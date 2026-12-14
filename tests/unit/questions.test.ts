import { describe, expect, it } from 'vitest'
import { QUESTION_IDS, questionIdsSchema, questionsFor, questionText } from '@/lib/booking/questions'

describe('question templates', () => {
  it('every id has both kk and ru text', () => {
    for (const id of QUESTION_IDS) {
      expect(questionText(id, 'ru')).toBeTruthy()
      expect(questionText(id, 'kk')).toBeTruthy()
    }
  })

  it('a kind gets its own question first, an unknown kind only the common ones', () => {
    expect(questionsFor('job_shadow')[0]).toBe('hard')
    expect(questionsFor('nope')).not.toContain('hard')
    expect(questionsFor('nope').length).toBeGreaterThan(0)
  })
})

describe('questionIdsSchema', () => {
  it('takes up to 3 different ids from the white list', () => {
    expect(questionIdsSchema.safeParse({ questionIds: ['day', 'start', 'study'] }).success).toBe(true)
    expect(questionIdsSchema.safeParse({ questionIds: [] }).success).toBe(true)
  })

  it('rejects a 4th id, a duplicate, an unknown id and free text', () => {
    expect(questionIdsSchema.safeParse({ questionIds: ['day', 'start', 'study', 'city'] }).success).toBe(false)
    expect(questionIdsSchema.safeParse({ questionIds: ['day', 'day'] }).success).toBe(false)
    expect(questionIdsSchema.safeParse({ questionIds: ['made_up'] }).success).toBe(false)
    expect(questionIdsSchema.safeParse({ questionIds: ['Сколько вы получаете?'] }).success).toBe(false)
  })
})
