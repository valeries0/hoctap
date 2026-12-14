import {
  test,
  expect,
  attachErrorWatchers,
  expectNoHorizontalOverflow,
  loginViaUi,
  logoutViaUi,
  navigateViaShell,
} from './fixtures.js';

test.describe('Quản trị tài khoản và phân công R02', () => {
  test('Phân công giảng viên mới và thu hồi quyền giảng viên cũ ngay lập tức', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    const newTeacher = await fx.createUser('TEACHER', { fullName: 'Giảng viên Kế Nhiệm' });
    const course = await fx.createClass({ teacherId: fx.teacher.id, isOpen: false });
    const oldTeacherSession = await fx.login(fx.teacher);

    try {
      // Xác nhận giảng viên cũ ban đầu có quyền thao tác lớp.
      const beforeRes = await fx.request(`/classes/${course.id}`, { token: oldTeacherSession.token });
      expect(beforeRes.status).toBe(200);

      await loginViaUi(page, fx.admin.email, fx.admin.password);
      await expect(page).toHaveURL(/\/quan-tri$/);
      await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible();
      await navigateViaShell(page, 'Tài khoản');
      await expect(page.getByRole('heading', { name: 'Quản lý tài khoản' })).toBeVisible();

      await navigateViaShell(page, 'Phân công');
      await expect(page).toHaveURL(/\/quan-tri\/lop-hoc-phan/);
      await expect(page.getByRole('heading', { name: 'Phân công lớp học phần' })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await page.getByPlaceholder('Mã lớp hoặc tên lớp…').fill(course.code);
      await page.getByRole('button', { name: 'Tìm lớp', exact: true }).click();

      const row = page.locator(isMobile ? 'article' : 'tbody tr').filter({ hasText: course.code }).first();
      await expect(row).toBeVisible();
      await expect(row).toContainText(fx.teacher.fullName);

      await row.getByRole('button', { name: 'Phân công', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('heading', { name: 'Phân công giảng viên' })).toBeVisible();
      await dialog.getByLabel(/Chọn giảng viên phụ trách/i).selectOption(newTeacher.id);
      await dialog.getByRole('button', { name: 'Lưu phân công' }).click();

      await expect(page.getByRole('status')).toContainText('Đã phân công giảng viên');
      await expect(row).toContainText(newTeacher.fullName);

      await page.reload();
      await expect(row).toBeVisible();
      await expect(row).toContainText(newTeacher.fullName);
      await expectNoHorizontalOverflow(page);

      // Giảng viên cũ lập tức mất quyền trên API.
      const oldRead = await fx.request(`/classes/${course.id}`, { token: oldTeacherSession.token });
      expect(oldRead.status).toBe(403);
      const oldToggle = await fx.request(`/classes/${course.id}/registration`, {
        method: 'PUT',
        token: oldTeacherSession.token,
        body: { isOpen: true },
      });
      expect(oldToggle.status).toBe(403);

      // Kiểm tra giao diện khi giảng viên cũ truy cập URL lớp đã chuyển giao.
      await logoutViaUi(page);
      await loginViaUi(page, fx.teacher.email, fx.teacher.password);
      await page.goto(`/giang-day/lop/${course.id}`);
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập lớp học phần này');

      // Giảng viên mới có thể quản lý và mở đăng ký lớp ngay.
      await logoutViaUi(page);
      await loginViaUi(page, newTeacher.email, newTeacher.password);
      await page.goto(`/giang-day/lop/${course.id}`);
      await expect(page.getByRole('heading', { name: course.name })).toBeVisible();
      await page.getByRole('button', { name: 'Mở đăng ký' }).click();
      await expect(page.getByText('Đang mở đăng ký').first()).toBeVisible();
      await expectNoHorizontalOverflow(page);

      errors.assertClean({ allowNetworkErrors: true });
    } finally {
      errors.detach();
    }
  });

  test('Khóa, mở khóa tài khoản, thu hồi phiên cũ và chặn tự khóa admin', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    const target = await fx.createUser('STUDENT', { fullName: 'Sinh viên Cần Khóa' });
    const targetSession = await fx.login(target);

    try {
      const activeMe = await fx.request('/me', { token: targetSession.token });
      expect(activeMe.status).toBe(200);

      await loginViaUi(page, fx.admin.email, fx.admin.password);
      await expect(page).toHaveURL(/\/quan-tri$/);
      await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible();
      await navigateViaShell(page, 'Tài khoản');
      await expect(page.getByRole('heading', { name: 'Quản lý tài khoản' })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      // Tìm và khóa tài khoản mục tiêu.
      await page.getByPlaceholder('Mã số, họ tên hoặc email…').fill(target.code);
      await page.getByRole('button', { name: 'Tìm', exact: true }).click();

      const targetRow = page.locator(isMobile ? 'article' : 'tbody tr').filter({ hasText: target.code }).first();
      await expect(targetRow).toBeVisible();
      await expect(targetRow).toContainText('Hoạt động');

      await targetRow.getByRole('button', { name: 'Khóa', exact: true }).click();
      const lockDialog = page.getByRole('dialog');
      await expect(lockDialog.getByRole('heading', { name: 'Khóa tài khoản' })).toBeVisible();
      await lockDialog.getByRole('button', { name: 'Xác nhận khóa' }).click();

      await expect(page.getByRole('status')).toContainText('Đã khóa tài khoản');
      await expect(targetRow).toContainText('Đã khóa');

      await page.reload();
      await expect(targetRow).toBeVisible();
      await expect(targetRow).toContainText('Đã khóa');

      // Phiên cũ của tài khoản bị khóa lập tức trả 401.
      const revokedMe = await fx.request('/me', { token: targetSession.token });
      expect(revokedMe.status).toBe(401);

      // Admin không thể tự khóa chính mình (SELF_PROTECTED).
      await page.getByPlaceholder('Mã số, họ tên hoặc email…').fill(fx.admin.code);
      await page.getByRole('button', { name: 'Tìm', exact: true }).click();
      const selfRow = page.locator(isMobile ? 'article' : 'tbody tr').filter({ hasText: fx.admin.code }).first();
      await expect(selfRow).toBeVisible();
      await selfRow.getByRole('button', { name: 'Khóa', exact: true }).click();
      const selfDialog = page.getByRole('dialog');
      await selfDialog.getByRole('button', { name: 'Xác nhận khóa' }).click();
      await expect(page.getByRole('alert')).toContainText('Không thể tự khóa tài khoản');
      await page.keyboard.press('Escape');
      await expect(selfDialog).toBeHidden();

      // Tài khoản bị khóa không thể đăng nhập qua giao diện.
      await logoutViaUi(page);
      await page.getByLabel(/Email hoặc mã số/i).fill(target.email);
      await page.getByLabel(/^Mật khẩu/i).fill(target.password);
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await expect(page.getByRole('alert')).toBeVisible();
      await expect(page).toHaveURL(/\/dang-nhap$/);

      // Admin mở khóa lại tài khoản và người dùng đăng nhập thành công.
      await loginViaUi(page, fx.admin.email, fx.admin.password);
      await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible();
      await navigateViaShell(page, 'Tài khoản');
      await page.getByPlaceholder('Mã số, họ tên hoặc email…').fill(target.code);
      await page.getByRole('button', { name: 'Tìm', exact: true }).click();
      await expect(targetRow).toBeVisible();
      await expect(targetRow).toContainText('Đã khóa');
      await targetRow.getByRole('button', { name: 'Mở khóa', exact: true }).click();
      const unlockDialog = page.getByRole('dialog');
      await expect(unlockDialog.getByRole('heading', { name: 'Mở khóa tài khoản' })).toBeVisible();
      await unlockDialog.getByRole('button', { name: 'Xác nhận mở khóa' }).click();

      await expect(page.getByRole('status')).toContainText('Đã mở khóa tài khoản');
      await expect(targetRow).toContainText('Hoạt động');

      await logoutViaUi(page);
      await loginViaUi(page, target.code, target.password);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      errors.assertClean({ allowNetworkErrors: true });
    } finally {
      errors.detach();
    }
  });
});
