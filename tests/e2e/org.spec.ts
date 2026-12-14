import { juryLogin } from './helpers'
import { expect, test, type APIRequestContext } from '@playwright/test'
import kk from '../../src/i18n/messages/kk.json' with { type: 'json' }
import ru from '../../src/i18n/messages/ru.json' with { type: 'json' }

async function teamWithQuickDemo(request: APIRequestContext) {
  expect((await juryLogin(request)).status()).toBe(200)
  const quick = await request.post('/api/admin/demo/quick', { data: {} })
  expect(quick.status()).toBe(201)
  return (await quick.json()) as { orgId: string; opportunityId: string }
}
async function loginPath(request: APIRequestContext, orgId: string, lang: 'ru' | 'kk' = 'ru') {
  const res = await request.post(`/api/admin/orgs/${orgId}/login-link`, { data: {} })
  expect(res.status()).toBe(201)
  const body = await res.json()
  return (lang === 'ru' ? body.ruPath : body.kkPath) as string
}

test('a student books, the team sends a sign-in link, the employer confirms, the student sees it with the contact', async ({ page, browser }) => {
  const team = await (await browser.newContext()).newPage()
  const { orgId, opportunityId } = await teamWithQuickDemo(team.request)

  // The jury walks the student path on a phone where it is signed in: a test session, which books test invitations.
  expect((await juryLogin(page.request)).status()).toBe(200)
  await page.request.post('/api/sessions', { data: { lang: 'ru', gradeBand: '11', interests: ['creative'], baselineContacts: 0 } })
  await page.goto(`/ru/o/${opportunityId}`)
  await page.getByLabel(/Как к тебе обращаться/).fill('Дана')
  await page.getByRole('button', { name: 'Записаться' }).click()
  await expect(page.getByTestId('booking-status')).toHaveAttribute('data-status', 'requested')

  const employer = await (await browser.newContext()).newPage()
  await employer.goto(await loginPath(team.request, orgId))
  await expect(employer.getByRole('heading', { name: 'Вход в кабинет: Демо: фотостудия' })).toBeVisible()
  await employer.getByRole('button', { name: 'Войти в кабинет' }).click()
  await expect(employer.getByTestId('org-name')).toHaveText('Демо: фотостудия')
  // No bot token in this run: the cabinet says so instead of showing a button that cannot work.
  await expect(employer.getByTestId('org-telegram')).toHaveText('Telegram-бот на этом сайте пока не подключён. Заявки видны здесь, в кабинете.')
  const card = employer.getByTestId('org-booking').filter({ hasText: 'Дана, 11 класс' })
  await expect(card).toHaveAttribute('data-status', 'requested')
  await expect(card.getByTestId('org-parent')).toHaveText('Родитель в курсе: пока нет')
  await card.getByRole('button', { name: 'Подтвердить' }).click()
  await expect(employer.getByTestId('org-booking').filter({ hasText: 'Дана, 11 класс' })).toHaveAttribute('data-status', 'confirmed')

  await page.reload()
  await expect(page.getByTestId('booking-status')).toHaveAttribute('data-status', 'confirmed')
  await expect(page.getByText(/Контакт для связи: тестовый контакт/)).toBeVisible()
})

test('an employer publishes an invitation in three steps (kk, 360px); the jury sees the test one, a real student does not', async ({ page, browser }) => {
  const team = await (await browser.newContext()).newPage()
  const { orgId } = await teamWithQuickDemo(team.request)
  const token = (await loginPath(team.request, orgId, 'kk')).split('/login/')[1]
  expect((await page.request.post('/api/org/login', { data: { token } })).status()).toBe(200)

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/kk/org/new')
  const f = kk.org.form
  await page.getByLabel(f.titleRu, { exact: true }).fill('Демо: день в типографии')
  await page.getByText(kk.interests.creative).click()
  await page.getByRole('button', { name: kk.common.next }).click()
  await page.getByLabel(f.time).fill('2030-03-15T10:00')
  await page.getByRole('button', { name: kk.common.next }).click()
  await page.getByRole('button', { name: f.publish }).click()
  await expect(page.getByText(f.needLocation)).toBeVisible()
  await page.getByLabel(f.location).fill('Теміртау, тест мекенжайы')
  await page.getByLabel(f.safetyAgree).check()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.getByRole('button', { name: f.publish }).click()

  await expect(page).toHaveURL(/\/kk\/org\?created=1$/)
  await expect(page.getByText(f.published)).toBeVisible()
  await expect(page.getByTestId('org-slot').filter({ hasText: 'Демо: день в типографии' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  const jury = await (await browser.newContext()).newPage()
  expect((await juryLogin(jury.request)).status()).toBe(200)
  await jury.goto('/ru/opportunities')
  await expect(jury.getByTestId('opp-link').filter({ hasText: 'Демо: день в типографии' })).toBeVisible()

  // Anything made under the public demo password stays out of a real student's list.
  const student = await (await browser.newContext()).newPage()
  await student.goto('/ru/opportunities')
  // Wait until the streamed list arrived (empty or not), then check the test invitation is not in it.
  await expect(student.getByText(ru.opps.empty).or(student.getByTestId('opp-link').first())).toBeVisible()
  await expect(student.getByTestId('opp-link').filter({ hasText: 'Демо: день в типографии' })).toHaveCount(0)
})

test('a sign-in link that is wrong explains what to do; the cabinet without a link says how to get in', async ({ page }) => {
  await page.goto('/kk/org/login/' + 'x'.repeat(43))
  await expect(page.getByTestId('org-login-problem')).toHaveText(kk.org.loginUnknown)
  await page.goto('/ru/org')
  await expect(page.getByText('Чтобы открыть кабинет, перейдите по ссылке', { exact: false })).toBeVisible()
  await page.goto('/ru/org/safety')
  await expect(page.getByRole('link', { name: 'Трудовой кодекс РК на adilet.zan.kz' })).toHaveAttribute('href', 'https://adilet.zan.kz/rus/docs/K1500000414')
})

test('repeat a completed demo visit with new date and capacity at 360px', async ({ page, browser }) => {
  const team = await browser.newContext()
  try {
    const { orgId } = await teamWithQuickDemo(team.request)
    const old = await team.request.post('/api/admin/opportunities', { data: {
      orgId, kind: 'job_shadow', titleRu: 'QA: повтор пробы', startsAt: '2020-01-01T10:00:00+05:00',
      tags: ['creative'], durationMinutes: 90, capacity: 5, groupFormat: 'group', locationText: 'QA',
    } })
    expect(old.status()).toBe(201)
    const { id } = await old.json()
    expect((await team.request.patch(`/api/admin/opportunities/${id}`, { data: { status: 'published' } })).status()).toBe(200)
    const token = (await loginPath(team.request, orgId, 'kk')).split('/login/')[1]
    expect((await page.request.post('/api/org/login', { data: { token } })).status()).toBe(200)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/kk/org')
    const visits = page.getByTestId('org-slot').filter({ hasText: 'QA: повтор пробы' })
    await visits.getByRole('link', { name: kk.org.repeatSlot }).click()
    await expect(page.getByLabel(kk.org.form.titleRu, { exact: true })).toHaveValue('QA: повтор пробы')
    await page.getByRole('button', { name: kk.common.next }).click()
    const date = page.getByLabel(kk.org.form.time)
    const capacity = page.getByLabel(kk.org.form.capacity)
    await expect(date).toHaveValue('')
    await expect(capacity).toHaveValue('')
    await date.fill('2030-03-15T10:00')
    await capacity.fill('2')
    await page.getByRole('button', { name: kk.common.next }).click()
    await page.getByLabel(kk.org.form.safetyAgree).check()
    await page.getByRole('button', { name: kk.org.form.publish }).click()
    await expect(visits).toHaveCount(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  } finally {
    await team.close()
  }
})

test('a student requests a weekend and accepts the host proposal at 360px', async ({ page, browser }) => {
  const team = await browser.newContext()
  const employer = await browser.newContext()
  try {
    const { orgId, opportunityId } = await teamWithQuickDemo(team.request)
    const token = (await loginPath(team.request, orgId, 'kk')).split('/login/')[1]
    expect((await employer.request.post('/api/org/login', { data: { token } })).status()).toBe(200)
    // The test invitation is only visible to a test session: sign in as the jury first (decision 103).
    expect((await juryLogin(page.request)).status()).toBe(200)
    expect((await page.request.post('/api/sessions', { data: { lang: 'kk', gradeBand: '10', interests: ['creative'], baselineContacts: 0 } })).status()).toBe(201)
    await page.setViewportSize({ width: 360, height: 760 })
    await page.goto(`/kk/o/${opportunityId}`)
    await page.getByLabel(kk.opp.timeChoice).selectOption('weekend')
    await page.getByRole('button', { name: kk.opp.requestTime }).click()
    await expect(page.getByText(kk.booking.awaitTime)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    const cabinet = await employer.newPage()
    await cabinet.setViewportSize({ width: 360, height: 760 })
    await cabinet.goto('/kk/org')
    const row = cabinet.getByTestId('org-booking').filter({ hasText: kk.org.timePreference.weekend })
    await expect(row).toBeVisible()
    await expect(row.getByRole('button', { name: kk.org.confirm, exact: true })).toHaveCount(0)
    const match = page.url().match(/\/b\/([^/]+)$/)
    const bookingId = match![1]
    expect((await employer.request.patch(`/api/org/bookings/${bookingId}`, {
      data: { action: 'propose_time', proposedAt: '2030-03-15T10:00:00+05:00' },
    })).status()).toBe(200)
    await page.reload()
    await page.getByRole('button', { name: kk.booking.acceptTime }).click()
    await expect(page.getByTestId('booking-status')).toHaveAttribute('data-status', 'confirmed')
  } finally {
    await Promise.all([team.close(), employer.close()])
  }
})

test('participants see a scheduled discussion attached to a micro-task at 360px', async ({ page, browser }) => {
  const team = await browser.newContext()
  try {
    const { orgId } = await teamWithQuickDemo(team.request)
    expect((await team.request.patch(`/api/admin/orgs/${orgId}`, { data: { safeFormats: ['job_shadow', 'micro_task'] } })).status()).toBe(200)
    const token = (await loginPath(team.request, orgId, 'kk')).split('/login/')[1]
    expect((await page.request.post('/api/org/login', { data: { token } })).status()).toBe(200)
    await page.setViewportSize({ width: 360, height: 760 })
    await page.goto('/kk/org/new')
    await page.getByText(kk.kinds.micro_task, { exact: true }).click()
    await page.getByLabel(kk.org.form.titleRu, { exact: true }).fill('QA: встреча с заданием')
    await page.getByLabel(kk.org.form.titleKk, { exact: true }).fill('QA: тапсырма және кездесу')
    await page.getByLabel(kk.org.form.groupReview).check()
    await page.getByText(kk.interests.creative).click()
    await page.getByRole('button', { name: kk.common.next }).click()
    await expect(page.getByText(kk.org.form.reviewNeedsTask)).toBeVisible()
    await page.getByLabel(kk.org.form.taskBrief, { exact: true }).fill('QA тапсырмасы')
    await page.getByRole('button', { name: kk.common.next }).click()
    await page.getByLabel(kk.org.form.time).fill('2030-03-15T10:00')
    await page.getByRole('button', { name: kk.common.next }).click()
    await page.getByLabel(kk.org.form.location).fill('QA')
    await page.getByLabel(kk.org.form.safetyAgree).check()
    await page.getByRole('button', { name: kk.org.form.publish }).click()
    await page.getByRole('link', { name: 'QA: тапсырма және кездесу' }).click()
    await expect(page.getByRole('heading', { name: kk.opp.taskWithReview })).toBeVisible()
    await expect(page.getByText(kk.opp.taskWithReviewHint)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  } finally {
    await team.close()
  }
})

test('after a demo meeting My tries suggests a new test invitation at 360px', async ({ page, browser }) => {
  const team = await browser.newContext()
  const employer = await browser.newContext()
  try {
    const { orgId } = await teamWithQuickDemo(team.request)
    const publish = async (title: string) => {
      const created = await team.request.post('/api/admin/opportunities', { data: {
        orgId, kind: 'job_shadow', titleRu: title, tags: ['engineering', 'law'],
        durationMinutes: 60, capacity: 3, groupFormat: 'group',
      } })
      expect(created.status()).toBe(201)
      const { id } = await created.json()
      expect((await team.request.patch(`/api/admin/opportunities/${id}`, { data: { status: 'published' } })).status()).toBe(200)
      return id as string
    }
    const first = await publish('QA: первая встреча')
    const second = await publish('QA: вторая встреча')
    // The test invitation is only visible to a test session: sign in as the jury first (decision 103).
    expect((await juryLogin(page.request)).status()).toBe(200)
    expect((await page.request.post('/api/sessions', { data: { lang: 'kk', gradeBand: '10', interests: ['law'], baselineContacts: 0 } })).status()).toBe(201)
    const booked = await page.request.post('/api/bookings', { data: { opportunityId: first, idempotencyKey: crypto.randomUUID() } })
    expect(booked.status()).toBe(201)
    const { bookingId } = await booked.json()
    await page.setViewportSize({ width: 360, height: 760 })
    await page.goto('/kk/me')
    const suggestions = page.getByTestId('next-invitations')
    await expect(suggestions).toHaveCount(0)
    const token = (await loginPath(team.request, orgId, 'kk')).split('/login/')[1]
    expect((await employer.request.post('/api/org/login', { data: { token } })).status()).toBe(200)
    for (const action of ['confirm', 'complete']) {
      expect((await employer.request.patch(`/api/org/bookings/${bookingId}`, { data: { action } })).status()).toBe(200)
    }
    await page.reload()
    await expect(suggestions.getByRole('heading', { name: kk.me.nextTitle })).toBeVisible()
    await expect(suggestions.locator(`a[href="/kk/o/${first}"]`)).toHaveCount(0)
    await expect(suggestions.locator(`a[href="/kk/o/${second}"]`)).toContainText(kk.badge.demo)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  } finally {
    await Promise.all([team.close(), employer.close()])
  }
})
