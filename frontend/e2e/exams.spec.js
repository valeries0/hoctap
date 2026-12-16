import { test, expect, loginViaUi, logoutViaUi, expectNoHorizontalOverflow } from './fixtures.js';

test('Giảng viên tạo hai đợt thi và sinh viên lọc lịch của mình', async ({ page, fx }) => {
  const c = await fx.createClass({ name: 'Lập trình nâng cao', endsOn: '2026-12-31' });
  await fx.prisma.enrollment.create({ data: { classId: c.id, studentId: fx.student.id } });
  await loginViaUi(page, fx.teacher.code, fx.teacher.password);
  await page.goto('/giang-day/lop/' + c.id);
  const dialog = page.getByRole('dialog');
  const open = page.getByRole('button', { name: 'Tạo lịch thi' });
  await open.click();
  await expect(dialog).toContainText('1 sinh viên');
  await expect(dialog.getByLabel('Ngày thi')).toHaveAttribute('min', '2027-01-01');
  await dialog.getByLabel('Ngày thi').fill('2027-01-02');
  await dialog.getByLabel('Phòng thi').fill('419-A3');
  await dialog.getByRole('button', { name: 'Tạo lịch thi' }).click();
  await expect(page.getByText(/Đã tạo lịch thi đợt 1/)).toBeVisible();
  await page.goto('/lich-thi');
  await open.click();
  await dialog.getByLabel('Lớp học phần', { exact: true }).selectOption(c.id);
  await dialog.getByLabel('Ngày thi').fill('2027-01-09');
  await dialog.getByLabel('Phòng thi').fill('222-A2');
  await dialog.getByLabel('Hình thức').selectOption('Tiểu luận');
  await dialog.getByRole('button', { name: 'Tạo lịch thi' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('main')).toContainText('222-A2');
  await logoutViaUi(page);
  await loginViaUi(page, fx.student.code, fx.student.password);
  await page.goto('/lich-thi');
  await expect(page.getByLabel('Học kỳ', { exact: true })).toHaveValue('HK1');
  await expect(open).toHaveCount(0);
  await page.getByLabel('Tìm học phần').fill('lap trinh');
  await expect(page.locator('main')).toContainText('419-A3');
  await expect(page.locator('main')).toContainText('Chưa thanh toán');
  await page.getByLabel('Ngày thi').fill('2027-01-09');
  await expect(page.locator('main')).not.toContainText('419-A3');
  await expect(page.locator('main')).toContainText('222-A2');
  await expectNoHorizontalOverflow(page);
});

test('Chỉ đợt đã qua hiển thị kết quả dù lớp đã công bố điểm', async ({ page, fx }) => {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const date = n => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
  const { id: classId } = await fx.createClass({ startsOn: date(-90), endsOn: date(-5) });
  const { id: enrollmentId } = await fx.prisma.enrollment.create({ data: { studentId: fx.student.id, classId } });
  const { id: publicationId } = await fx.prisma.publication.create({ data: { classId, publisherId: fx.teacher.id, version: 1 } });
  await fx.prisma.publicationResult.create({ data: { classId, publicationId, enrollmentId, finalScore: 8.5, passed: true, details: [] } });
  await fx.prisma.courseClass.update({ where: { id: classId }, data: { gradeVersion: 1, publishedVersion: 1, publishedAt: new Date() } });
  await fx.prisma.exam.createMany({ data: [-1, 0, 1].map(n => ({
    classId, date: new Date(date(n)), round: n + 2, method: 'Tự luận', time: '07:00', room: '101-A1',
  })) });
  await loginViaUi(page, fx.student.code, fx.student.password);
  await page.goto('/lich-thi');
  const rows = page.locator('main tbody tr:visible, main article:visible');
  const past = rows.filter({ hasText: 'Đã qua' });
  await expect(past).toContainText('8.5');
  await expect(past).toContainText('Đạt');
  for (const status of ['Hôm nay', 'Đang chờ']) {
    const row = rows.filter({ hasText: status });
    await expect(row.getByText('Chưa có kết quả', { exact: true })).toHaveCount(2);
    await expect(row).not.toContainText('8.5');
  }
});
