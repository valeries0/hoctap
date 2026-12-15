import { test, expect, loginViaUi, expectNoHorizontalOverflow } from './fixtures.js';

test('Học phí theo kỳ, hủy rồi xác nhận giao dịch giả lập', async ({ page, fx }) => {
  const course = await fx.createClass({ credits: 3 });
  await fx.prisma.enrollment.create({ data: { studentId: fx.student.id, classId: course.id } });
  await loginViaUi(page, fx.student.code, fx.student.password);
  await page.goto('/tai-chinh/cong-no');
  await expect(page.getByText(course.code, { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const pay = page.getByRole('button', { name: /^Thanh toán/ }).first();
  const dialog = page.getByRole('dialog');
  await pay.click();
  await expect(dialog).toContainText('2.400.000');
  await dialog.getByRole('button', { name: /Hủy/ }).click();
  await expect(dialog).toHaveCount(0);
  await pay.click();
  await dialog.getByRole('button', { name: /Thanh toán|Xác nhận/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Đã thanh toán', { exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Lịch sử giao dịch' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Đã hủy' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Đã thanh toán' })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
});

test('Thống kê tài chính quản trị', async ({ page, fx }) => {
  await loginViaUi(page, fx.admin.code, fx.admin.password);
  await page.goto('/quan-tri/tai-chinh');
  await expect(page.getByRole('spinbutton')).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(2);
  await expectNoHorizontalOverflow(page);
});
