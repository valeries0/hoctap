import {
  test, expect, loginViaUi, logoutViaUi, expectNoHorizontalOverflow, attachErrorWatchers,
} from './fixtures.js';

test('Hồ sơ bổ sung lưu riêng theo tài khoản, che số định danh và cho xóa trường', async ({ page, fx }) => {
  const errors = attachErrorWatchers(page);
  await loginViaUi(page, fx.student.code, fx.student.password);
  await page.goto('/ho-so');
  const identity = page.getByRole('region', { name: 'Định danh' });
  const edit = identity.getByRole('button', { name: 'Sửa định danh' });
  const save = identity.getByRole('button', { name: 'Lưu' });
  await edit.click();
  await identity.getByLabel('Số định danh').fill('000000000000');
  await identity.getByLabel('Nơi cấp').fill('Đơn vị cấp thử nghiệm');
  await expectNoHorizontalOverflow(page);
  await save.click();
  await expect(identity).toContainText('•••• 0000');
  await page.reload();
  await expect(identity).toContainText('Đơn vị cấp thử nghiệm');
  await edit.click();
  await expect(identity.getByLabel('Số định danh')).toHaveValue('000000000000');
  await identity.getByLabel('Số định danh').clear();
  await save.click();
  await expect(identity).toContainText('Đã lưu thông tin.');
  await expect(identity).not.toContainText('•••• 0000');
  await expect(identity).toContainText('Đơn vị cấp thử nghiệm');
  await logoutViaUi(page);
  await loginViaUi(page, fx.teacher.code, fx.teacher.password);
  await page.goto('/ho-so');
  await expect(edit).toBeVisible();
  await expect(identity).not.toContainText('Đơn vị cấp thử nghiệm');
  await expectNoHorizontalOverflow(page);
  errors.assertClean();
  errors.detach();
});
