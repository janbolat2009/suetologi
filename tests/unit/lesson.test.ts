import { describe, expect, it } from 'vitest'
import { buildLesson, pickLessonInvitations, pickLessonOrgs, type LessonOrg } from '@/lib/lesson'
import ru from '@/i18n/messages/ru.json'
import kk from '@/i18n/messages/kk.json'

const org = (over: Partial<LessonOrg>): LessonOrg => ({ id: crypto.randomUUID(), name: 'Орг', status: 'verified', acceptsTeens: true, isDemo: false, openSlots: 0, ...over })

describe('pickLessonOrgs', () => {
  it('takes only verified organizations that accept teenagers, at most 3, real ones and those with seats first', () => {
    const picked = pickLessonOrgs([
      org({ name: 'Ждёт проверки', status: 'pending' }),
      org({ name: 'Заблокирована', status: 'blocked' }),
      org({ name: 'Без подростков', acceptsTeens: false }),
      org({ name: 'Тестовая', isDemo: true, openSlots: 5 }),
      org({ name: 'Без мест' }),
      org({ name: 'С местами', openSlots: 2 }),
      org({ name: 'Ещё одна' }),
    ])
    expect(picked.map((o) => o.name)).toEqual(['С местами', 'Без мест', 'Ещё одна'])
  })
})

describe('buildLesson', () => {
  it('fills exactly 45 minutes without gaps and ends with booking a real day at work', () => {
    const lesson = buildLesson('10', [org({ name: 'Аптека', openSlots: 1 })], ru.lesson)
    expect(lesson.blocks[0]!.from).toBe(0)
    expect(lesson.blocks.at(-1)!.to).toBe(45)
    lesson.blocks.slice(1).forEach((b, i) => expect(b.from).toBe(lesson.blocks[i]!.to))
    expect(lesson.blocks.at(-1)!.kind).toBe('book')
    expect(lesson.orgs.map((o) => o.name)).toEqual(['Аптека'])
  })

  it('the 5-minute task depends on the grade; the plan is the same for the same input', () => {
    const t9 = buildLesson('9', [], ru.lesson).task
    const t11 = buildLesson('11', [], ru.lesson).task
    expect(t9).not.toEqual(t11)
    expect(buildLesson('9', [], kk.lesson)).toEqual(buildLesson('9', [], kk.lesson))
  })

  it('without verified organizations it says so instead of inventing any', () => {
    const lesson = buildLesson('9', [org({ status: 'pending' })], ru.lesson)
    expect(lesson.orgs).toEqual([])
    expect(lesson.blocks.find((b) => b.kind === 'orgs')!.steps).toEqual([ru.lesson.blocks.orgs.none])
  })

  it.each([
    ['ru', ru.lesson],
    ['kk', kk.lesson],
  ] as const)('%s: with no open invitation it never promises a booking for everyone and invents nothing', (_, t) => {
    const cases: LessonOrg[][] = [[], [org({ status: 'pending', openSlots: 4 })], [org({ name: 'Аптека', openSlots: 0 })], [org({ isDemo: true, openSlots: 0 })]]
    for (const orgs of cases) {
      const lesson = buildLesson('11', orgs, t)
      expect(lesson.hasInvites).toBe(false)
      const text = lesson.blocks.flatMap((b) => [b.title, ...b.steps]).join('\n')
      expect(text).toContain(t.blocks.intro.goalEmpty)
      expect(text).not.toContain(t.blocks.intro.goal)
      expect(text).not.toContain(t.blocks.book.steps[1]!)
      expect(text).not.toContain(t.blocks.book.steps.at(-1)!)
      expect(lesson.blocks.find((b) => b.kind === 'book')!.steps).toEqual(t.blocks.book.emptySteps)
      expect(lesson.blocks.find((b) => b.kind === 'book')!.title).toBe(t.blocks.book.emptyTitle)
      // Still a full 45 minutes ending in the last block.
      expect(lesson.blocks.at(-1)!.to).toBe(45)
    }
  })

  it('a checked organization without seats is listed, but the plan says there is nothing to book yet', () => {
    const lesson = buildLesson('10', [org({ name: 'Аптека', openSlots: 0 })], ru.lesson)
    const orgsBlock = lesson.blocks.find((b) => b.kind === 'orgs')!
    expect(orgsBlock.steps.at(-1)).toBe(ru.lesson.blocks.orgs.noSeats)
    expect(orgsBlock.steps.join(' ')).not.toContain(ru.lesson.blocks.orgs.invite)
  })

  it('with a seat in an open invitation the plan keeps the goal and the booking block', () => {
    const lesson = buildLesson('9', [org({ openSlots: 1 })], ru.lesson)
    expect(lesson.hasInvites).toBe(true)
    expect(lesson.blocks.find((b) => b.kind === 'intro')!.steps.at(-1)).toBe(ru.lesson.blocks.intro.goal)
    expect(lesson.blocks.find((b) => b.kind === 'book')!.steps).toEqual(ru.lesson.blocks.book.steps)
  })
})

it('offers dated real group invitations with free seats, up to three', () => {
  const good = { id: 'open', startsAt: new Date(), isDemo: false, groupFormat: 'group', seatsLeft: 2 }
  const selected = pickLessonInvitations([
    { ...good, id: 'demo', isDemo: true },
    { ...good, id: 'full', seatsLeft: 0 },
    { ...good, id: 'undated', startsAt: null },
    { ...good, id: 'call', groupFormat: 'phone' },
    good,
    { ...good, id: 'second' },
    { ...good, id: 'third' },
    { ...good, id: 'fourth' },
  ])
  expect(selected.map((invitation) => invitation.id)).toEqual(['open', 'second', 'third'])
  expect(buildLesson('11', [], kk.lesson).blocks.at(-1)?.steps).toEqual(kk.lesson.blocks.book.emptySteps)
})
