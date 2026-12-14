import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as login } from '@/app/api/admin/login/route'
import { POST as addInterview } from '@/app/api/admin/research/interviews/route'
import { DELETE as delInterview } from '@/app/api/admin/research/interviews/[id]/route'
import { POST as addHypothesis } from '@/app/api/admin/research/hypotheses/route'
import { POST as addPlan } from '@/app/api/admin/research/hypotheses/plan/route'
import { PATCH as patchHypothesis } from '@/app/api/admin/research/hypotheses/[id]/route'
import { POST as addSession } from '@/app/api/admin/research/sessions/route'
import { DELETE as delSession } from '@/app/api/admin/research/sessions/[id]/route'
import { POST as addResult } from '@/app/api/admin/research/sessions/[id]/results/route'
import { POST as addSus } from '@/app/api/admin/research/sessions/[id]/sus/route'
import { GET as exportKind } from '@/app/api/admin/export/[kind]/route'
import { POST as resetDemo } from '@/app/api/admin/demo/reset/route'
import { POST as answerSurvey } from '@/app/api/survey/route'
import { hashPassword } from '@/server/auth'
import { db } from '@/server/db'
import { resetDb } from '../helpers/db'

const B = 'http://localhost/api'
let ip = 0
function req(url: string, init: { method?: string; body?: unknown; cookie?: string } = {}) {
  const headers = new Headers({ 'content-type': 'application/json', 'x-forwarded-for': `10.1.0.${++ip % 250}` })
  if (init.cookie) headers.set('cookie', init.cookie)
  return new NextRequest(url, { method: init.method ?? 'POST', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) })
}
const p = <T extends Record<string, string>>(v: T) => ({ params: Promise.resolve(v) })
async function loginAs(password: string): Promise<string> {
  const res = await login(req(`${B}/admin/login`, { body: { password } }))
  return res.headers.get('set-cookie')!.match(/tandau_staff=[^;]+/)![0]
}
const exportText = async (kind: string, cookie: string, query = '') =>
  (await exportKind(req(`${B}/admin/export/${kind}${query}`, { method: 'GET', cookie }), p({ kind }))).text()

const interview = { heldOn: '2026-12-13', segment: 'student', who: '16–17 лет, ученица 10 класса', method: 'call', quote: '«Из взрослых по профессии никого не знаю»' }
const session = { label: 'Р1', age: 15, role: 'ученик 9 класса', round: 1, device: 'Android, Chrome' }
const survey = { ageBand: '14-15', plan5: 'unknown', contacts: '0', employers: '0', reasons: ['salary'], tryDay: 'maybe', barrier: 'awkward' }

let admin = ''
let demo = ''
beforeAll(async () => {
  process.env.ADMIN_PASSWORD_HASH = await hashPassword('correct horse battery staple')
  process.env.DEMO_PASSWORD = 'demo-pass'
})
beforeEach(async () => {
  await resetDb()
  admin = await loginAs('correct horse battery staple')
  demo = await loginAs('demo-pass')
})

describe('evidence log', () => {
  it('only the admin writes interviews; a phone number in «who» is refused; export has the README header', async () => {
    expect((await addInterview(req(`${B}/admin/research/interviews`, { body: interview }))).status).toBe(401)
    expect((await addInterview(req(`${B}/admin/research/interviews`, { body: interview, cookie: demo }))).status).toBe(403)
    const bad = { ...interview, who: 'Айгерим +7 701 123 45 67' }
    expect((await addInterview(req(`${B}/admin/research/interviews`, { body: bad, cookie: admin }))).status).toBe(400)
    const res = await addInterview(req(`${B}/admin/research/interviews`, { body: interview, cookie: admin }))
    expect(res.status).toBe(201)
    const md = await exportText('interviews', admin)
    expect(md.startsWith('| № | дата | кто: возрастная группа и роль | как: лично/звонок/чат | главное дословно | что изменили в продукте |')).toBe(true)
    expect(md).toContain('| 1 | 13.12.2026 | 16–17 лет, ученица 10 класса | звонок |')
    const { id } = await res.json()
    expect((await delInterview(req(`${B}/admin/research/interviews/${id}`, { method: 'DELETE', cookie: admin }), p({ id }))).status).toBe(204)
  })

  it('starting hypotheses come from the plan once; a refuted one is exported as such', async () => {
    expect((await (await addPlan(req(`${B}/admin/research/hypotheses/plan`, { body: {}, cookie: admin }))).json()).added).toBe(5)
    expect((await (await addPlan(req(`${B}/admin/research/hypotheses/plan`, { body: {}, cookie: admin }))).json()).added).toBe(0)
    const { id } = await (await addHypothesis(req(`${B}/admin/research/hypotheses`, { body: { statement: 'Своя гипотеза' }, cookie: admin }))).json()
    const patch = { askedWhom: '3 школьника', learned: 'всем интереснее визит', status: 'refuted', productChange: 'визит первым в списке' }
    expect((await patchHypothesis(req(`${B}/admin/research/hypotheses/${id}`, { method: 'PATCH', body: patch, cookie: admin }), p({ id }))).status).toBe(200)
    const md = await exportText('hypotheses', admin)
    expect(md.startsWith('| № | гипотеза | кого спрашивали | что узнали | подтвердилась? | что изменили |')).toBe(true)
    expect(md).toContain('| 6 | Своя гипотеза | 3 школьника | всем интереснее визит | нет, опровергнута | визит первым в списке |')
    expect(md.split('\n').filter((l) => l.includes('ещё проверяем'))).toHaveLength(5)
  })

  it('testing mode: three results and SUS; a task run again replaces the result; export and SUS mean', async () => {
    const { id } = await (await addSession(req(`${B}/admin/research/sessions`, { body: session, cookie: admin }))).json()
    const post = (body: unknown) => addResult(req(`${B}/admin/research/sessions/${id}/results`, { body, cookie: admin }), p({ id }))
    expect((await post({ taskKey: 'conditions', outcome: 'yes', seconds: 70 })).status).toBe(201)
    expect((await post({ taskKey: 'book', outcome: 'no', seconds: 200, obstacles: 'первый раз' })).status).toBe(201)
    expect((await post({ taskKey: 'book', outcome: 'hint', seconds: 85, obstacles: 'не нашёл кнопку' })).status).toBe(201)
    expect((await post({ taskKey: 'path', outcome: 'yes', seconds: 40 })).status).toBe(201)
    expect((await post({ taskKey: 'other', outcome: 'yes', seconds: 1 })).status).toBe(400)
    const sus = await addSus(req(`${B}/admin/research/sessions/${id}/sus`, { body: { answers: [5, 1, 5, 1, 5, 1, 5, 1, 5, 1] }, cookie: admin }), p({ id }))
    expect(await sus.json()).toEqual({ score: 100 })
    const bad = await addSus(req(`${B}/admin/research/sessions/${id}/sus`, { body: { answers: [3, 3, 3] }, cookie: admin }), p({ id }))
    expect(bad.status).toBe(400)
    const md = await exportText('tests', admin)
    expect(md.startsWith('| № | кто: возраст и роль | задача | справился: да / с подсказкой / нет | время | что мешало |')).toBe(true)
    expect(md).toContain('| с подсказкой | 1 мин 25 с | не нашёл кнопку |')
    expect(md).not.toContain('первый раз')
    expect(md.match(/^\| \d+ \|/gm)).toHaveLength(3)
    expect(md).toContain('SUS: среднее 100,0 из 100 (ответов: 1).')
  })

  it('the jury tries testing mode on test data: invisible to the admin export, cleared by the team demo reset; cannot touch real sessions', async () => {
    const real = (await (await addSession(req(`${B}/admin/research/sessions`, { body: session, cookie: admin }))).json()).id
    const mine = (await (await addSession(req(`${B}/admin/research/sessions`, { body: { ...session, label: 'Ж1' }, cookie: demo }))).json()).id
    await addResult(req(`${B}/admin/research/sessions/${mine}/results`, { body: { taskKey: 'path', outcome: 'yes', seconds: 9 }, cookie: demo }), p({ id: mine }))
    const forbidden = await addResult(req(`${B}/admin/research/sessions/${real}/results`, { body: { taskKey: 'path', outcome: 'no', seconds: 9 }, cookie: demo }), p({ id: real }))
    expect(forbidden.status).toBe(403)
    expect((await delSession(req(`${B}/admin/research/sessions/${real}`, { method: 'DELETE', cookie: demo }), p({ id: real }))).status).toBe(403)
    expect(await exportText('tests', admin)).not.toContain('Ж1')
    const demoMd = await exportText('tests', demo)
    expect(demoMd).toMatch(/^> ТЕСТОВЫЕ ДАННЫЕ/)
    expect(demoMd).toContain('Ж1')
    expect(demoMd).not.toContain('Р1')
    // Reset is team-only (the demo password is public): the team clears the jury's test data.
    await resetDemo(req(`${B}/admin/demo/reset`, { body: {}, cookie: admin }))
    const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from usability_sessions`
    expect(n).toBe(1)
  })
})

describe('anonymous survey', () => {
  it('stores closed answers only, counts staff answers as test data, and the README summary reflects real ones', async () => {
    expect((await answerSurvey(req(`${B}/survey`, { body: survey }))).status).toBe(201)
    expect((await answerSurvey(req(`${B}/survey`, { body: { ...survey, tryDay: 'yes', employers: '3-5' } }))).status).toBe(201)
    expect((await answerSurvey(req(`${B}/survey`, { body: { ...survey, comment: 'меня зовут Дана' } }))).status).toBe(400)
    const staff = await answerSurvey(req(`${B}/survey`, { body: survey, cookie: demo }))
    expect(await staff.json()).toEqual({ ok: true, test: true })
    const rows = await db()<{ is_demo: boolean; age_band: string }[]>`select is_demo, age_band from survey_responses order by is_demo`
    expect(rows.map((r) => r.is_demo)).toEqual([false, false, true])
    const md = await exportText('survey', admin, '?method=' + encodeURIComponent('ссылка в чате класса'))
    expect(md).toContain('Размер выборки: 2')
    expect(md).toContain('Способ набора: ссылка в чате класса')
    expect(md).toContain('2 из 2 (100%) хотели бы сходить на день')
    expect(md).toContain('Меньше 30 ответов')
  })

  it('a whole class behind one address can answer; the limit only stops a flood', async () => {
    const same = () => {
      const r = new NextRequest(`${B}/survey`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.9.9.9' }, body: JSON.stringify(survey) })
      return answerSurvey(r)
    }
    const codes = []
    // 60 per hour per address: one school Wi-Fi or carrier address serves a whole class.
    for (let i = 0; i < 61; i++) codes.push((await same()).status)
    expect(codes.slice(0, 60).every((c) => c === 201)).toBe(true)
    expect(codes[60]).toBe(429)
  })
})
