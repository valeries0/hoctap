import { test, expect, loginViaUi, expectNoHorizontalOverflow } from './fixtures.js'

test('Tìm lớp không dấu và chuyển lịch theo ngày hoặc tuần', async ({ page, fx }) => {
  await fx.createClass({
    isOpen: true,
    name: 'Lập trình Đồ họa',
    startsOn: '2026-09-01',
    endsOn: '2026-12-30'
  })

  await loginViaUi(page, fx.teacher.code, fx.teacher.password)

  await page.goto('/giang-day/lop?q=lap%20trinh')
  await expect(page.getByText('Lập trình Đồ họa')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.goto('/thoi-khoa-bieu')
  await expect(page.getByLabel('Tuần học')).toBeVisible()
  await expect(page.getByLabel('Ngày cụ thể')).toBeVisible()

  const dateInput = page.getByLabel('Ngày cụ thể')
  await dateInput.fill('2026-11-05')
  await expect(page).toHaveURL(/weekStart=2026-11-02/)
  await expectNoHorizontalOverflow(page)

  await page.getByLabel('Tuần học').selectOption({ index: 1 })
  await expect(page).toHaveURL(/weekStart=2026-08-31/)
  await expectNoHorizontalOverflow(page)
})
