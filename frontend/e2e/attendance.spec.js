import {
  test,
  expect,
  attachErrorWatchers,
  expectNoHorizontalOverflow,
  loginViaUi,
  logoutViaUi,
} from './fixtures.js';

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 850 },
  { name: 'tablet', width: 768, height: 850 },
  { name: 'desktop', width: 1280, height: 850 },
];

const EXPECTED_403_CONSOLE_RE = /Failed to load resource: the server responded with a status of 403\b/i;

async function enrollStudent(fx, student, classId) {
  const session = await fx.login(student);
  const response = await fx.request(`/classes/${classId}/enrollment`, {
    method: 'POST',
    token: session.token,
  });
  expect(response.status).toBe(201);
  return session;
}

async function verifyAcrossThreeViewports(page, assertForViewport) {
  const original = page.viewportSize() ?? { width: 1280, height: 850 };
  try {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await expectNoHorizontalOverflow(page);
      if (assertForViewport) {
        await assertForViewport(viewport);
      }
    }
  } finally {
    await page.setViewportSize(original);
  }
}

function assertOnlyExpected403Errors(errors) {
  expect(
    errors.pageErrors,
    `Lỗi JavaScript không bắt được: ${errors.pageErrors.join('; ')}`
  ).toEqual([]);
  const unexpectedConsole = errors.consoleErrors.filter(
    text => !EXPECTED_403_CONSOLE_RE.test(text)
  );
  expect(
    unexpectedConsole,
    `Lỗi console không mong muốn: ${unexpectedConsole.join('; ')}`
  ).toEqual([]);
}

test.describe('Điểm danh xuyên hai vai trò R05', () => {
  test('Tạo/sửa buổi, trạng thái bẩn, Enter/Escape, tải lại, ba viewport và lịch sử điểm danh sinh viên', async ({
    page,
    fx,
  }) => {
    const errors = attachErrorWatchers(page);
    const student2 = await fx.createUser('STUDENT', { fullName: 'Trần Văn Bình' });
    const course = await fx.createClass({
      teacherId: fx.teacher.id,
      isOpen: true,
      startsOn: '2026-09-01',
      endsOn: '2026-12-31',
    });

    const getTeacherStudentRow = (code, viewportWidth = page.viewportSize()?.width ?? 1280) =>
      page
        .locator('section[aria-label="Quản lý điểm danh"]')
        .locator(viewportWidth < 768 ? 'ul li' : 'tbody tr')
        .filter({ hasText: code })
        .first();

    try {
      const student1Session = await enrollStudent(fx, fx.student, course.id);
      await enrollStudent(fx, student2, course.id);

      await loginViaUi(page, fx.teacher.email, fx.teacher.password);
      await page.goto(`/giang-day/lop/${course.id}?tab=attendance`);
      await expect(page.getByRole('heading', { name: 'Buổi điểm danh' })).toBeVisible();
      await expect(page.getByText('Chưa có buổi học nào cho lớp này')).toBeVisible();
      await expectNoHorizontalOverflow(page);

      // Tạo buổi học 1 và kiểm tra chặn ngày trùng.
      await page.getByLabel('Tạo buổi học mới').fill('2026-09-10');
      await page.getByRole('button', { name: 'Tạo buổi', exact: true }).click();
      await expect(page.getByText('Đã tạo buổi học ngày 10/09/2026.')).toBeVisible();
      await expect(page.getByText('Phiên bản 0')).toBeVisible();

      const student1Row = getTeacherStudentRow(fx.student.code);
      const student2Row = getTeacherStudentRow(student2.code);
      await expect(student1Row).toBeVisible();
      await expect(student2Row).toBeVisible();
      await expect(student1Row).toContainText('Chưa ghi nhận');
      await expectNoHorizontalOverflow(page);

      await page.getByLabel('Tạo buổi học mới').fill('2026-09-10');
      await page.getByRole('button', { name: 'Tạo buổi', exact: true }).click();
      await expect(page.getByText('Lớp học phần đã có buổi học trong ngày này.')).toBeVisible();

      // Kiểm tra trạng thái bẩn và phím Escape để hủy nháp.
      const student1Absent = student1Row.getByRole('radio', { name: /^Vắng\b/ });
      await student1Absent.click();
      await expect(student1Absent).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByText('Có 1 thay đổi chưa lưu')).toBeVisible();
      await expect(student1Row).toContainText('Chưa lưu');
      await expect(page.getByRole('button', { name: 'Lưu điểm danh' })).toBeEnabled();

      await student1Absent.press('Escape');
      await expect(page.getByText('Đã hủy các thay đổi điểm danh chưa lưu.')).toBeVisible();
      await expect(student1Absent).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByRole('button', { name: 'Lưu điểm danh' })).toBeDisabled();

      // Ghi điểm danh cho 2 sinh viên và nhấn Enter để lưu nhanh.
      await student1Row.getByRole('radio', { name: /^Có mặt\b/ }).click();
      const student2Excused = student2Row.getByRole('radio', { name: /^Có phép\b/ });
      await student2Excused.click();
      await expect(page.getByText('Có 2 thay đổi chưa lưu')).toBeVisible();

      await student2Excused.press('Enter');
      await expect(page.getByText('Đã lưu điểm danh cho 2 sinh viên.')).toBeVisible();
      await expect(page.getByText('Phiên bản 1')).toBeVisible();
      await expect(page.getByText('Tất cả thay đổi của buổi học đã được đồng bộ.')).toBeVisible();

      // Tải lại trang xác nhận dữ liệu bền vững và kiểm tra đủ ba viewport (375/768/1280).
      await page.reload();
      await expect(page.getByText('Phiên bản 1')).toBeVisible();
      await verifyAcrossThreeViewports(page, async viewport => {
        const row1 = getTeacherStudentRow(fx.student.code, viewport.width);
        const row2 = getTeacherStudentRow(student2.code, viewport.width);
        await expect(row1).toBeVisible();
        await expect(row2).toBeVisible();
        await expect(row1.getByRole('radio', { name: /^Có mặt\b/ })).toHaveAttribute('aria-checked', 'true');
        await expect(row2.getByRole('radio', { name: /^Có phép\b/ })).toHaveAttribute('aria-checked', 'true');
      });

      // Khai báo lại locator sau reload để sửa buổi 1, kiểm tra cảnh báo bẩn và đóng bằng Escape.
      const reloadedStudent1Row = getTeacherStudentRow(fx.student.code);
      const reloadedStudent1Absent = reloadedStudent1Row.getByRole('radio', { name: /^Vắng\b/ });
      await reloadedStudent1Absent.click();
      await expect(page.getByText('Có 1 thay đổi chưa lưu')).toBeVisible();

      await page.getByLabel('Tạo buổi học mới').fill('2026-09-17');
      await page.getByRole('button', { name: 'Tạo buổi', exact: true }).click();
      const dirtyDialog = page.getByRole('dialog');
      await expect(dirtyDialog.getByRole('heading', { name: 'Thay đổi điểm danh chưa được lưu' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dirtyDialog).toBeHidden();
      await expect(page.getByText('Có 1 thay đổi chưa lưu')).toBeVisible();

      await page.getByRole('button', { name: 'Lưu điểm danh' }).click();
      await expect(page.getByText('Đã lưu điểm danh cho 1 sinh viên.')).toBeVisible();
      await expect(page.getByText('Phiên bản 2')).toBeVisible();

      // Tạo buổi 2 (fx.student Có mặt, student2 chưa ghi) và buổi 3 (chưa ghi nhận).
      await page.getByLabel('Tạo buổi học mới').fill('2026-09-17');
      await page.getByRole('button', { name: 'Tạo buổi', exact: true }).click();
      await expect(page.getByText('Đã tạo buổi học ngày 17/09/2026.')).toBeVisible();
      await getTeacherStudentRow(fx.student.code).getByRole('radio', { name: /^Có mặt\b/ }).click();
      await page.getByRole('button', { name: 'Lưu điểm danh' }).click();
      await expect(page.getByText('Đã lưu điểm danh cho 1 sinh viên.')).toBeVisible();

      await page.getByLabel('Tạo buổi học mới').fill('2026-09-24');
      await page.getByRole('button', { name: 'Tạo buổi', exact: true }).click();
      await expect(page.getByText('Đã tạo buổi học ngày 24/09/2026.')).toBeVisible();

      const sessionSelect = page
        .locator('section[aria-label="Quản lý điểm danh"]')
        .getByLabel(/Chọn buổi học/i);
      await expect(sessionSelect).toBeVisible();
      const sessionOptions = sessionSelect.locator('option');
      await expect(sessionOptions).toHaveCount(3);
      await expect(sessionOptions.nth(0)).toContainText('10/09/2026');
      await expect(sessionOptions.nth(1)).toContainText('17/09/2026');
      await expect(sessionOptions.nth(2)).toContainText('24/09/2026');

      // Sinh viên đăng nhập xem lịch sử điểm danh, tải lại và kiểm tra đủ ba viewport.
      await logoutViaUi(page);
      expect((await fx.request('/auth/logout', { method: 'POST', token: student1Session.token })).status).toBe(200);
      await loginViaUi(page, fx.student.code, fx.student.password);
      await page.goto(`/lop-cua-toi/${course.id}?tab=attendance`);

      const assertStudentHistory = async (viewportWidth = page.viewportSize()?.width ?? 1280) => {
        const historySection = page.locator('section[aria-label="Lịch sử điểm danh của tôi"]');
        await expect(historySection).toBeVisible();
        const summaryCards = historySection.locator('.grid').first().locator('> div');
        await expect(summaryCards.filter({ hasText: 'Có mặt' })).toContainText('1');
        await expect(summaryCards.filter({ hasText: 'Vắng' })).toContainText('1');
        await expect(summaryCards.filter({ hasText: 'Có phép' })).toContainText('0');
        await expect(summaryCards.filter({ hasText: 'Chưa ghi nhận' })).toContainText('1');

        const items = historySection.locator(viewportWidth < 768 ? 'ul li' : 'tbody tr');
        await expect(items).toHaveCount(3);
        await expect(items.nth(0)).toContainText('10/09/2026');
        await expect(items.nth(0)).toContainText('Vắng');
        await expect(items.nth(1)).toContainText('17/09/2026');
        await expect(items.nth(1)).toContainText('Có mặt');
        await expect(items.nth(2)).toContainText('24/09/2026');
        await expect(items.nth(2)).toContainText('Chưa ghi nhận');
      };

      await assertStudentHistory();
      await page.reload();
      await verifyAcrossThreeViewports(page, async viewport => {
        await assertStudentHistory(viewport.width);
      });

      errors.assertClean();
    } finally {
      errors.detach();
    }
  });

  test('Chặn sai quyền điểm danh với giảng viên khác và sinh viên ngoài lớp', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const otherTeacher = await fx.createUser('TEACHER', { fullName: 'Giảng viên Khác' });
    const outsiderStudent = await fx.createUser('STUDENT', { fullName: 'Sinh viên Ngoài Lớp' });
    const course = await fx.createClass({
      teacherId: fx.teacher.id,
      isOpen: true,
      startsOn: '2026-09-01',
      endsOn: '2026-12-31',
    });

    try {
      const otherTeacherSession = await fx.login(otherTeacher);
      const outsiderSession = await fx.login(outsiderStudent);

      const forbiddenSessions = await fx.request(`/classes/${course.id}/sessions`, {
        token: otherTeacherSession.token,
      });
      expect(forbiddenSessions.status).toBe(403);

      const forbiddenCreate = await fx.request(`/classes/${course.id}/sessions`, {
        method: 'POST',
        token: otherTeacherSession.token,
        body: { date: '2026-09-10' },
      });
      expect(forbiddenCreate.status).toBe(403);

      const forbiddenMine = await fx.request(`/classes/${course.id}/my-attendance`, {
        token: outsiderSession.token,
      });
      expect(forbiddenMine.status).toBe(403);

      expect((await fx.request('/auth/logout', { method: 'POST', token: otherTeacherSession.token })).status).toBe(200);
      await loginViaUi(page, otherTeacher.email, otherTeacher.password);
      await page.goto(`/giang-day/lop/${course.id}?tab=attendance`);
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập lớp học phần này');
      await expectNoHorizontalOverflow(page);

      await logoutViaUi(page);
      expect((await fx.request('/auth/logout', { method: 'POST', token: outsiderSession.token })).status).toBe(200);
      await loginViaUi(page, outsiderStudent.email, outsiderStudent.password);
      await page.goto(`/lop-cua-toi/${course.id}?tab=attendance`);
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập lớp học phần này');

      await page.goto(`/giang-day/lop/${course.id}?tab=attendance`);
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập');
      await expectNoHorizontalOverflow(page);

      assertOnlyExpected403Errors(errors);
    } finally {
      errors.detach();
    }
  });
});
