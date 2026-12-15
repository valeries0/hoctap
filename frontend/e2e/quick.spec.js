import { test, expect, loginViaUi, expectNoHorizontalOverflow } from './fixtures.js'

test('Tìm lớp không dấu và chuyển lịch theo ngày hoặc tuần', async ({ page, fx }) => {
  await fx.createClass({
    isOpen: true,
    name: 'Lập trình Đồ họa',
    startsOn: '2026-09-01',
    endsOn: '2026-12-30'
  })

  await loginViaUi(page, fx.teacher.code, fx.teacher.password)

  const trigger = page.getByRole('button', { name: 'Bộ lọc lớp học phần' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Bộ lọc lớp học phần' })
  await dialog.getByLabel('Từ khóa').fill('lap trinh')
  await dialog.getByLabel('Năm học').selectOption('2026-2027')
  await dialog.getByLabel('Học kỳ').selectOption('HK1')
  await dialog.getByLabel('Trạng thái đăng ký').selectOption('true')
  await expectNoHorizontalOverflow(page)
  await dialog.getByRole('button', { name: 'Tìm kiếm' }).click()
  await expect(page).toHaveURL(/giang-day\/lop\?q=lap\+trinh&academicYear=2026-2027&semester=HK1&isOpen=true/)
  await expect(page.getByText('Lập trình Đồ họa')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await trigger.click()
  await expect(dialog.getByLabel('Học kỳ')).toHaveValue('HK1')
  await dialog.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await dialog.getByRole('button', { name: 'Tìm kiếm' }).click()
  await expect(page).toHaveURL(/giang-day\/lop$/)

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
