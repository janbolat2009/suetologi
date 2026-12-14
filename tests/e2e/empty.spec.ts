import { expect, test } from '@playwright/test'

// A student without the team/jury sign-in sees no test organizations, so on a catalog without real ones every page must say so.
test('with no real invitations the pages do not promise a booking', async ({ page }) => {
  await page.goto('/ru/opportunities')
  await expect(page.getByText('Открытых приглашений сейчас нет')).toBeVisible()
  await expect(page.getByTestId('opp-link')).toHaveCount(0)

  await page.goto('/ru/lesson?grade=11')
  const lesson = page.getByTestId('lesson')
  await expect(lesson.locator('[data-block="intro"]')).toContainText('Открытых приглашений сейчас нет')
  await expect(lesson).not.toContainText('Цель — у каждого')
  await expect(lesson).not.toContainText('каждый уходит с записью')
  await expect(lesson.locator('[data-block="book"]')).toContainText('Следующий шаг без записи')
  await expect(lesson.getByRole('link', { name: 'Плакат с QR-кодом для записи' })).toHaveCount(0)

  await page.goto('/kk/lesson?grade=9')
  await expect(page.getByTestId('lesson').locator('[data-block="book"]')).toContainText('Жазылусыз келесі қадам')

  await page.goto('/ru')
  await expect(page.getByText('Потом сходи на день')).toHaveCount(0)
  await expect(page.getByText('Если приглашений нет, мы так и скажем.')).toBeVisible()

  await page.goto('/ru/opportunities/map')
  await expect(page.getByText('Проверенных организаций пока нет.')).toBeVisible()
})
