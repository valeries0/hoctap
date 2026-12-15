import { test, expect, loginViaUi, expectNoHorizontalOverflow } from './fixtures.js';

test('Chiếu và đọc ảnh QR, xác nhận đúng buổi, cập nhật bảng giảng viên và đóng mã', async ({ page, fx, context }) => {
  const course = await fx.createClass({ startsOn: '2026-01-01', endsOn: '2026-12-31', isOpen: true });
  const student = await fx.login(fx.student);
  const teacher = await fx.login(fx.teacher);
  const enroll = await fx.request(`/classes/${course.id}/enrollment`, { method: 'POST', token: student.token });
  expect(enroll.status).toBe(201);
  const lesson = await fx.request(`/classes/${course.id}/sessions`, {
    method: 'POST', token: teacher.token, body: { date: '2026-12-15' },
  });
  expect(lesson.status).toBe(201);
  await loginViaUi(page, fx.teacher.code, fx.teacher.password);
  await page.goto(`/giang-day/lop/${course.id}?tab=attendance`);
  const issued = page.waitForResponse(res => res.url().endsWith('/qr') && res.request().method() === 'POST');
  await page.getByRole('button', { name: 'Chiếu mã QR' }).click();
  const { token } = await (await issued).json();
  const qr = page.getByRole('img', { name: 'Mã QR điểm danh' });
  const image = await qr.screenshot();
  await expectNoHorizontalOverflow(page);

  const phone = await context.newPage();
  await loginViaUi(phone, fx.student.code, fx.student.password);
  await phone.getByRole('link', { name: 'Quét QR' }).click();
  if (phone.viewportSize().width === 1280) {
    // Giả lập camera bằng khung hình lấy từ chính màn hình trình chiếu.
    await phone.evaluate(async png => {
      const frame = new Image();
      frame.src = 'data:image/png;base64,' + png;
      await frame.decode();
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = frame.width;
        canvas.height = frame.height;
        const stream = canvas.captureStream(5);
        canvas.getContext('2d').drawImage(frame, 0, 0);
        return stream;
      };
    }, image.toString('base64'));
    await phone.getByRole('button', { name: 'Mở camera' }).click();
  } else {
    await phone.getByLabel('Ảnh QR').setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer: image });
  }
  await expect(phone.getByText(course.code, { exact: true })).toBeVisible();
  await phone.getByRole('button', { name: 'Xác nhận điểm danh' }).click();
  await expect(phone.getByText('Đã ghi nhận có mặt')).toBeVisible();
  await expectNoHorizontalOverflow(phone);
  await expect(page.getByText('Có mặt 1/1')).toBeVisible({ timeout: 9000 });

  const guest = await context.newPage();
  await guest.goto('/diem-danh#' + token);
  await expect(guest).toHaveURL(/\/dang-nhap$/);
  await loginViaUi(guest, fx.student.code, fx.student.password);
  await expect(guest.getByText('Đã ghi nhận có mặt')).toBeVisible();
  await page.getByRole('button', { name: 'Đóng điểm danh QR' }).click();
  await expect(qr).toBeHidden();
  await guest.goto('/');
  await guest.goto('/diem-danh#' + token);
  await expect(guest.getByText(/Mã QR không hợp lệ/)).toBeVisible();
});
