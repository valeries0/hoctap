import { test, expect, expectNoHorizontalOverflow, loginViaUi, navigateViaShell } from './fixtures.js';

test('Quản trị viên tạo liên kết cho sinh viên đặt lại mật khẩu', async ({ page, fx }) => {
  await fx.prisma.user.update({ where: { id: fx.student.id }, data: { phone: '0900000001' } });
  await loginViaUi(page, fx.admin.email, fx.admin.password);
  await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible();
  await navigateViaShell(page, 'Tài khoản');
  await page.getByPlaceholder('Mã số, họ tên hoặc email…').fill(fx.student.code);
  await page.getByRole('button', { name: 'Tìm', exact: true }).click();
  const row = page.locator('article:visible, tbody tr:visible').filter({ hasText: fx.student.code }).first();
  await expect(row).toContainText('0900000001');
  await row.getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
  await page.getByRole('button', { name: 'Tạo liên kết' }).click();
  const link = await page.getByLabel('Đường dẫn đặt lại mật khẩu').inputValue();
  await expectNoHorizontalOverflow(page);
  const reset = await page.context().newPage();
  await reset.goto(link);
  await reset.locator('[name=newPassword]').fill('NewPassword!123');
  await expect(reset).toHaveURL(/\/dat-lai-mat-khau$/);
  await reset.locator('[name=confirmPassword]').fill('NewPassword!123');
  await reset.getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
  await expect(reset.getByText(/Đặt lại mật khẩu thành công/)).toBeVisible();
  await expectNoHorizontalOverflow(reset);
  await reset.close();
});
