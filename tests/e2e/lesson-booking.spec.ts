import { expect, test } from '@playwright/test'
import postgres from 'postgres'
import ru from '../../src/i18n/messages/ru.json' with { type: 'json' }

test.use({ viewport: { width: 360, height: 760 } })

test('teacher QR leads back to the same invitation after anonymous onboarding at 360px', async ({ page }) => {
  // This fixture exercises the real-data filter in the isolated Playwright database.
  const sql = postgres('postgres://postgres:postgres@127.0.0.1:54331/postgres', { max: 1, prepare: false })
  let orgId: string | undefined
  try {
    const [org] = await sql`insert into orgs (place_id, name, kind, source, accepts_teens, verified_status)
      values ('temirtau', 'QA fixture', 'business', 'Playwright', true, 'verified') returning id`
    const fixtureId = org!.id as string
    orgId = fixtureId
    const [invitation] = await sql`insert into opportunities (place_id, org_id, kind, title_ru, title_kk, starts_at, duration_minutes, capacity, group_format, status)
      values ('temirtau', ${fixtureId}, 'job_shadow', 'QA приглашение', 'QA шақыру', now() + interval '1 day', 60, 3, 'group', 'published')
      returning id`
    const id = invitation!.id
    await page.goto('/ru/lesson?grade=11')
    await page.getByTestId('lesson-invitations').getByRole('link', { name: ru.lesson.posterLink }).click()
    await expect(page.getByTestId('poster')).toContainText(`/ru/o/${id}`)
    await page.goto(`/ru/o/${id}`)
    await page.getByRole('link', { name: ru.conditions.start }).click()
    await page.getByText('10 класс', { exact: true }).click()
    await page.getByRole('button', { name: ru.common.next }).click()
    await page.getByText(ru.interests.it, { exact: true }).click()
    await page.getByRole('button', { name: ru.common.next }).click()
    await page.getByText(ru.onboarding.baseline.options['0'], { exact: true }).click()
    await page.getByRole('button', { name: ru.onboarding.submit }).click()
    await page.getByRole('link', { name: ru.code.continue }).click()
    await expect(page).toHaveURL(new RegExp(`/ru/o/${id}$`))
    await expect(page.getByRole('button', { name: 'Записаться' })).toBeVisible()
    await page.goto('/kk/lesson?grade=11')
    await expect(page.getByTestId('lesson-invitations')).toContainText('QA шақыру')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  } finally {
    try {
      if (orgId) await sql`delete from orgs where id = ${orgId}`
    } finally {
      await sql.end()
    }
  }
})

test('a stale demo invitation offers a similar bookable visit in Kazakh at 360px', async ({ page }) => {
  const { juryLogin } = await import('./helpers')
  expect((await juryLogin(page.request)).status()).toBe(200)
  const demo = await page.request.post('/api/admin/demo/quick', { data: {} })
  expect(demo.status()).toBe(201)
  const { orgId } = await demo.json()
  async function makeSlot(status: 'closed' | 'published') {
    const created = await page.request.post('/api/admin/opportunities', { data: {
      orgId, kind: 'mentor_call', titleRu: 'QA: встреча', tags: ['law'], durationMinutes: 30, capacity: 3, groupFormat: 'group',
    } })
    expect(created.status()).toBe(201)
    const { id } = await created.json()
    expect((await page.request.patch(`/api/admin/opportunities/${id}`, { data: { status } })).status()).toBe(200)
    return id as string
  }
  const old = await makeSlot('closed')
  const replacement = await makeSlot('published')
  await page.goto(`/kk/o/${old}`)
  await expect(page.getByText('Бұл шақыру жабылды.', { exact: true })).toBeVisible()
  const options = page.getByTestId('invitation-alternatives')
  await expect(options.locator(`a[href="/kk/o/${replacement}"]`)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})
