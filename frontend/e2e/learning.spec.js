import { readFile } from 'node:fs/promises';
import { test, expect, loginViaUi, logoutViaUi, navigateViaShell, expectNoHorizontalOverflow, attachErrorWatchers } from './fixtures.js';

test('Cố vấn và giảng viên đăng bài, sinh viên mở thông báo và tải tài liệu theo nguồn', async ({ page, fx }) => {
  const errors = attachErrorWatchers(page);
  const major = await fx.createMajor();
  const course = await fx.createClass();
  await fx.prisma.user.update({ where: { id: fx.teacher.id }, data: { facultyId: major.facultyId } });
  const room = await fx.prisma.homeroom.create({
    data: { code: fx.namespace, cohort: 'K2026', advisorId: fx.teacher.id, majorId: major.id },
  });
  await fx.prisma.user.update({
    where: { id: fx.student.id }, data: { majorId: major.id, homeroomId: room.id },
  });
  await fx.prisma.enrollment.create({ data: { studentId: fx.student.id, classId: course.id } });

  const library = 'Giáo trình ' + fx.namespace;
  const material = 'Bài tập ' + fx.namespace;
  const announcement = 'Lịch họp ' + fx.namespace;
  const link = 'https://example.org/lesson';
  async function publish(button, title, fileName) {
    await page.getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Tiêu đề').fill(title);
    if (title === announcement) {
      await dialog.getByLabel('Nội dung thông báo').fill('Hẹn gặp cả lớp vào thứ hai.');
    } else if (title === material) {
      await dialog.getByLabel('Lời nhắn').fill('Đọc kỹ trước giờ thực hành.');
      await dialog.getByLabel('Liên kết tài liệu').fill(link);
    }
    await dialog.getByLabel('Tệp đính kèm').setInputFiles({
      name: fileName, mimeType: 'text/plain', buffer: Buffer.from(title),
    });
    await expectNoHorizontalOverflow(page);
    await dialog.getByRole('button', { name: 'Đăng', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }

  async function verifyFile(title, fileName) {
    const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    const downloaded = page.waitForEvent('download');
    await card.getByRole('button', { name: 'Tải về' }).click();
    const file = await downloaded;
    expect(file.suggestedFilename()).toBe(fileName);
    expect(await readFile(await file.path(), 'utf8')).toBe(title);
    await expectNoHorizontalOverflow(page);
  }

  await loginViaUi(page, fx.admin.code, fx.admin.password);
  await page.goto('/tai-lieu-hoc-tap');
  await publish('Thêm tài liệu thư viện', library, 'giao-trinh.txt');
  await logoutViaUi(page);

  await loginViaUi(page, fx.teacher.code, fx.teacher.password);
  await page.goto('/lop-hanh-chinh');
  await page.getByRole('button', { name: 'Thông báo lớp', exact: true }).click();
  await publish('Đăng thông báo', announcement, 'lich-hop.txt');
  await page.goto('/giang-day/lop/' + course.id);
  await page.getByRole('tab', { name: 'Tài liệu', exact: true }).click();
  await publish('Chia sẻ tài liệu', material, 'bai-tap.txt');
  await logoutViaUi(page);

  await loginViaUi(page, fx.student.code, fx.student.password);
  await page.goto('/thong-bao');
  await page.getByRole('button', { name: 'Xem thông báo', exact: true }).click();
  await expect(page.getByText('Hẹn gặp cả lớp vào thứ hai.')).toBeVisible();
  await verifyFile(announcement, 'lich-hop.txt');
  await page.goto('/thong-bao');
  await page.getByRole('button', { name: 'Xem tài liệu', exact: true }).click();
  await expect(page.getByText('Đọc kỹ trước giờ thực hành.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở liên kết' })).toHaveAttribute('href', link);
  await verifyFile(material, 'bai-tap.txt');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
  await navigateViaShell(page, 'Tài liệu học tập');
  await page.getByRole('button', { name: 'Thư viện', exact: true }).click();
  await expect(page.getByText(material, { exact: true })).toBeHidden();
  await page.getByLabel('Tìm tài liệu').fill(fx.namespace);
  await verifyFile(library, 'giao-trinh.txt');
  errors.assertClean();
  errors.detach();
});
