import { readFile } from 'node:fs/promises';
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

function getNotificationPopover(page) {
  return page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Thông báo', exact: true }) })
    .last();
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

test.describe('Bảng điểm, công bố, thông báo, thống kê và xuất Excel R06–R08', () => {
  test('Cấu hình, nhập nhanh, thiếu điểm, công bố, sửa nháp, công bố lại, chuông đã đọc, thống kê, .xlsx và ba viewport', async ({
    page,
    fx,
  }) => {
    const errors = attachErrorWatchers(page);
    const student2 = await fx.createUser('STUDENT', { fullName: 'Lê Thị Mai' });
    const course = await fx.createClass({
      teacherId: fx.teacher.id,
      isOpen: true,
      startsOn: '2026-09-01',
      endsOn: '2026-12-31',
    });

    const getGradeStudentRow = (code, viewportWidth = page.viewportSize()?.width ?? 1280) =>
      page
        .locator('section[aria-label="Bảng điểm giảng viên"]')
        .locator(viewportWidth < 768 ? 'ul li' : 'tbody tr')
        .filter({ hasText: code })
        .first();

    try {
      const student1Session = await enrollStudent(fx, fx.student, course.id);
      const student2Session = await enrollStudent(fx, student2, course.id);

      // Trước khi công bố, sinh viên không thấy điểm nháp.
      const beforePublish = await fx.request(`/classes/${course.id}/results`, {
        token: student1Session.token,
      });
      expect(beforePublish.status).toBe(200);
      expect(await beforePublish.json()).toEqual({ publication: null });

      // Giảng viên mở tab Bảng điểm và cấu hình trọng số.
      await loginViaUi(page, fx.teacher.email, fx.teacher.password);
      await page.goto(`/giang-day/lop/${course.id}?tab=grades`);
      await expect(page.getByRole('heading', { name: 'Bảng điểm học phần' })).toBeVisible();
      await expect(page.getByText('Chưa có cấu hình thành phần điểm')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Công bố bảng điểm' })).toBeDisabled();
      await expectNoHorizontalOverflow(page);

      await page.getByRole('button', { name: 'Cấu hình trọng số' }).click();
      const configDialog = page.getByRole('dialog');
      await expect(configDialog.getByRole('heading', { name: 'Cấu hình trọng số bảng điểm' })).toBeVisible();

      await configDialog.locator('input[name="components[0].name"]').fill('Giữa kỳ');
      await configDialog.locator('input[name="components[0].weight"]').fill('40');
      await expect(configDialog.getByText('Còn thiếu 60%')).toBeVisible();
      await expect(configDialog.getByRole('button', { name: 'Lưu cấu hình' })).toBeDisabled();

      await configDialog.getByRole('button', { name: 'Thêm thành phần' }).click();
      await configDialog.locator('input[name="components[1].name"]').fill('Cuối kỳ');
      await configDialog.locator('input[name="components[1].weight"]').fill('60');
      await expect(configDialog.getByText('Đủ 100% — Sẵn sàng lưu')).toBeVisible();
      await configDialog.getByRole('button', { name: 'Lưu cấu hình' }).click();

      await expect(configDialog).toBeHidden();
      await expect(page.getByText('Đã lưu cấu hình trọng số (phiên bản 3).')).toBeVisible();
      await expect(page.getByText('Tổng trọng số: 100%')).toBeVisible();

      const student1Row = getGradeStudentRow(fx.student.code);
      const student2Row = getGradeStudentRow(student2.code);
      const student1Mid = student1Row.getByLabel(/^Điểm Giữa kỳ\s/);
      const student1Final = student1Row.getByLabel(/^Điểm Cuối kỳ\s/);
      const student2Mid = student2Row.getByLabel(/^Điểm Giữa kỳ\s/);

      // Kiểm tra trạng thái bẩn và phím Escape để hoàn tác ô đang sửa.
      await student1Mid.fill('9');
      await expect(page.getByText('Có 1 ô điểm chưa lưu')).toBeVisible();
      await expect(student1Row).toContainText('Chưa lưu');
      await expect(page.getByRole('button', { name: 'Công bố bảng điểm' })).toBeDisabled();

      await student1Mid.press('Escape');
      await expect(student1Mid).toHaveValue('');
      await expect(page.getByText('Tất cả điểm đã được lưu vào bản nháp hiện hành.')).toBeVisible();

      // Nhập nhanh điểm đủ (8 và 6 -> 6,8 Đạt) và điểm thiếu (0 và trống -> Chưa có điểm), lưu bằng Enter.
      await student1Mid.fill('8');
      await student1Final.fill('6');
      await student2Mid.fill('0');
      await expect(page.getByText('Có 3 ô điểm chưa lưu')).toBeVisible();
      await expect(student1Row).toContainText('6,8');
      await expect(student1Row).toContainText('Đạt');
      await expect(student2Row).toContainText('Chưa có điểm');

      await student2Mid.press('Enter');
      await expect(page.getByText('Đã lưu 3 ô điểm (phiên bản 4).')).toBeVisible();
      await expect(page.getByText('Phiên bản 4', { exact: true })).toBeVisible();

      // Tải lại để xác nhận điểm, trạng thái thiếu điểm và kiểm tra đủ ba viewport (375/768/1280).
      await page.reload();
      await expect(page.getByText('Phiên bản 4', { exact: true })).toBeVisible();
      await verifyAcrossThreeViewports(page, async viewport => {
        const row1 = getGradeStudentRow(fx.student.code, viewport.width);
        const row2 = getGradeStudentRow(student2.code, viewport.width);
        await expect(row1).toBeVisible();
        await expect(row2).toBeVisible();
        await expect(row1).toContainText('6,8');
        await expect(row2).toContainText('Chưa có điểm');
      });

      const reloadedStudent1Row = getGradeStudentRow(fx.student.code);
      const reloadedStudent2Row = getGradeStudentRow(student2.code);
      await expect(reloadedStudent1Row.getByLabel(/^Điểm Giữa kỳ\s/)).toHaveValue('8');
      await expect(reloadedStudent1Row.getByLabel(/^Điểm Cuối kỳ\s/)).toHaveValue('6');
      await expect(reloadedStudent2Row.getByLabel(/^Điểm Giữa kỳ\s/)).toHaveValue('0');
      await expect(reloadedStudent2Row.getByLabel(/^Điểm Cuối kỳ\s/)).toHaveValue('');

      // Công bố bảng điểm lần đầu.
      await page.getByRole('button', { name: 'Công bố bảng điểm' }).click();
      await expect(page.getByText('Đã công bố bảng điểm (phiên bản 4) cho 2 sinh viên.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Đã công bố' })).toBeDisabled();

      // Sửa điểm chưa công bố lại: 8*0,4 + 9*0,6 = 8,6.
      const reloadedStudent1Final = reloadedStudent1Row.getByLabel(/^Điểm Cuối kỳ\s/);
      await reloadedStudent1Final.fill('9');
      await reloadedStudent1Final.press('Enter');
      await expect(page.getByText(/Đã lưu 1 ô điểm vào bản nháp \(phiên bản 5\)/)).toBeVisible();
      await expect(page.getByText('Bản nháp mới chưa công bố').first()).toBeVisible();
      await expect(page.getByText('Nháp chờ công bố lại:')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Công bố lại' })).toBeEnabled();

      // Xác nhận sinh viên 2 vẫn nhận snapshot thiếu điểm hợp lệ.
      const student2Published = await fx.request(`/classes/${course.id}/results`, {
        token: student2Session.token,
      });
      expect(student2Published.status).toBe(200);
      const student2Payload = await student2Published.json();
      expect(student2Payload.publication.finalScore).toBeNull();
      expect(student2Payload.publication.passed).toBeNull();
      expect(student2Payload.publication.details[0].value).toBe(0);
      expect(student2Payload.publication.details[1].value).toBeNull();

      // Sinh viên 1 kiểm tra chuông, đánh dấu đã đọc và xác nhận chưa rò điểm nháp mới.
      await logoutViaUi(page);
      expect((await fx.request('/auth/logout', { method: 'POST', token: student1Session.token })).status).toBe(200);
      await loginViaUi(page, fx.student.code, fx.student.password);
      const unreadBell = page.getByRole('button', { name: 'Thông báo (1 chưa đọc)' });
      await expect(unreadBell).toBeVisible();
      await unreadBell.click();

      const firstBellPopover = getNotificationPopover(page);
      await expect(firstBellPopover).toBeVisible();
      await expect(firstBellPopover).toContainText(course.code);
      await expect(firstBellPopover).toContainText('Công bố kết quả');
      await firstBellPopover.getByRole('button', { name: 'Đánh dấu đã đọc' }).click();
      await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();
      await expect(firstBellPopover.getByRole('button', { name: 'Đánh dấu đã đọc' })).toBeHidden();

      await firstBellPopover.getByRole('button', { name: 'Xem kết quả' }).click();
      await expect(page).toHaveURL(new RegExp(`/lop-cua-toi/${course.id}[?]tab=results$`));
      const initialResultsSection = page.locator('section[aria-label="Kết quả học tập đã công bố"]');
      await expect(initialResultsSection).toContainText('6,8');
      await expect(initialResultsSection).toContainText('Đạt');
      await expect(initialResultsSection).not.toContainText('8,6');
      await expectNoHorizontalOverflow(page);

      await page.reload();
      await expect(page.locator('section[aria-label="Kết quả học tập đã công bố"]')).toContainText('6,8');
      await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();

      // Giảng viên công bố lại, xuất .xlsx và kiểm tra thống kê + lọc biểu đồ.
      await logoutViaUi(page);
      await loginViaUi(page, fx.teacher.email, fx.teacher.password);
      await page.goto(`/giang-day/lop/${course.id}?tab=grades`);
      await page.getByRole('button', { name: 'Công bố lại' }).click();
      await expect(page.getByText('Đã công bố lại bảng điểm (phiên bản 5) cho 2 sinh viên.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Đã công bố' })).toBeDisabled();

      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Xuất Excel' }).click(),
      ]);
      expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
      const downloadPath = await download.path();
      expect(downloadPath).toBeTruthy();
      const fileBytes = await readFile(downloadPath);
      expect(fileBytes.length).toBeGreaterThan(100);
      expect(fileBytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
      await expect(page.getByText(/Đã tải xuống tệp bảng điểm .*\.xlsx\./)).toBeVisible();

      await page.getByRole('tab', { name: 'Thống kê' }).click();
      await expect(page.getByRole('heading', { name: 'Thống kê học vụ' })).toBeVisible();
      await verifyAcrossThreeViewports(page, async () => {
        await expect(page.getByRole('heading', { name: 'Thống kê học vụ' })).toBeVisible();
      });

      await expect(page.locator('article').filter({ hasText: 'Sĩ số đang học' })).toContainText('2');
      await expect(page.locator('article').filter({ hasText: 'Thiếu điểm' })).toContainText('1');
      await expect(page.locator('article').filter({ hasText: 'Điểm trung bình' })).toContainText('8,6');
      await expect(page.locator('article').filter({ hasText: 'Tỷ lệ đạt' })).toContainText('100,0%');

      const statsList = page.locator('section[aria-label="Danh sách sinh viên theo thống kê"]');
      await page.getByRole('button', { name: /Chưa có điểm: 1 sinh viên/ }).click();
      await expect(statsList).toContainText('Đang lọc: Kết quả: Chưa có điểm');
      await expect(statsList).toContainText(student2.code);
      await expect(statsList).not.toContainText(fx.student.code);
      await statsList.getByRole('button', { name: 'Xóa lọc', exact: true }).click();
      await expect(statsList).toContainText(fx.student.code);
      await expect(statsList).toContainText(student2.code);

      await page.getByRole('button', { name: /Nhóm điểm 8 đến dưới 9: 1 sinh viên/ }).click();
      await expect(statsList).toContainText('Đang lọc: Nhóm điểm 8 đến dưới 9');
      await expect(statsList).toContainText(fx.student.code);
      await expect(statsList).not.toContainText(student2.code);
      await statsList.getByRole('button', { name: 'Xóa lọc', exact: true }).click();

      // Sinh viên 1 nhận thông báo công bố lại, mở kết quả mới, tải lại và kiểm tra ba viewport.
      await logoutViaUi(page);
      await loginViaUi(page, fx.student.code, fx.student.password);
      const republishedBell = page.getByRole('button', { name: 'Thông báo (1 chưa đọc)' });
      await expect(republishedBell).toBeVisible();
      await republishedBell.click();

      const republishedBellPopover = getNotificationPopover(page);
      await expect(republishedBellPopover).toBeVisible();
      const republishedItem = republishedBellPopover
        .locator('li')
        .filter({ hasText: 'Cập nhật kết quả' })
        .first();
      await expect(republishedItem).toBeVisible();
      await republishedItem.getByRole('button', { name: 'Xem kết quả' }).click();
      await expect(page).toHaveURL(new RegExp(`/lop-cua-toi/${course.id}[?]tab=results$`));
      await expect(page.locator('section[aria-label="Kết quả học tập đã công bố"]')).toContainText('8,6');
      await expect(page.locator('section[aria-label="Kết quả học tập đã công bố"]')).toContainText('Đạt');
      await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();

      await page.reload();
      await verifyAcrossThreeViewports(page, async () => {
        const resultsSection = page.locator('section[aria-label="Kết quả học tập đã công bố"]');
        await expect(resultsSection).toBeVisible();
        await expect(resultsSection).toContainText('8,6');
        await expect(resultsSection).toContainText('Đạt');
      });

      errors.assertClean();
    } finally {
      errors.detach();
    }
  });

  test('Chặn sai quyền ở bảng điểm, thống kê, xuất Excel và kết quả', async ({ page, fx }) => {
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

      for (const path of [`/classes/${course.id}/grades`, `/classes/${course.id}/stats`, `/classes/${course.id}/grades.xlsx`]) {
        const res = await fx.request(path, { token: otherTeacherSession.token });
        expect(res.status).toBe(403);
      }

      for (const path of [`/classes/${course.id}/results`, `/classes/${course.id}/grades`, `/classes/${course.id}/grades.xlsx`]) {
        const res = await fx.request(path, { token: outsiderSession.token });
        expect(res.status).toBe(403);
      }

      expect((await fx.request('/auth/logout', { method: 'POST', token: otherTeacherSession.token })).status).toBe(200);
      await loginViaUi(page, otherTeacher.email, otherTeacher.password);
      await page.goto(`/giang-day/lop/${course.id}?tab=grades`);
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập lớp học phần này');
      await page.goto(`/giang-day/lop/${course.id}?tab=stats`);
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập lớp học phần này');
      await expectNoHorizontalOverflow(page);

      await logoutViaUi(page);
      expect((await fx.request('/auth/logout', { method: 'POST', token: outsiderSession.token })).status).toBe(200);
      await loginViaUi(page, outsiderStudent.email, outsiderStudent.password);
      await page.goto(`/lop-cua-toi/${course.id}?tab=results`);
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập lớp học phần này');
      await page.goto(`/giang-day/lop/${course.id}?tab=grades`);
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập');
      await expectNoHorizontalOverflow(page);

      assertOnlyExpected403Errors(errors);
    } finally {
      errors.detach();
    }
  });
});
