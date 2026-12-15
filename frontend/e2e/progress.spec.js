import { test, expect, loginViaUi, logoutViaUi, expectNoHorizontalOverflow, attachErrorWatchers } from './fixtures.js';

test('Tải phiếu theo năm học và lớp, xem tiến trình từ lớp cố vấn', async ({ page, fx }) => {
  const errors = attachErrorWatchers(page);
  const major = await fx.createMajor();
  await fx.prisma.user.update({ where: { id: fx.teacher.id }, data: { facultyId: major.facultyId } });
  const room = await fx.prisma.homeroom.create({
    data: { advisorId: fx.teacher.id, majorId: major.id, cohort: 'K1', code: fx.namespace },
  });
  await fx.prisma.user.update({ where: { id: fx.student.id }, data: { majorId: major.id, homeroomId: room.id } });
  for (const year of [2020, 2021]) {
    const { id: classId } = await fx.createClass({
      startsOn: year + '-01-01', endsOn: year + '-05-30', academicYear: year + '-' + (year + 1), credits: 3,
    });
    const { id: enrollmentId } = await fx.prisma.enrollment.create({ data: { studentId: fx.student.id, classId } });
    const { id: publicationId } = await fx.prisma.publication.create({ data: { classId, publisherId: fx.teacher.id, version: 1 } });
    await fx.prisma.publicationResult.create({
      data: { publicationId, classId, enrollmentId, finalScore: 8, passed: true, details: [] },
    });
    await fx.prisma.courseClass.update({ where: { id: classId }, data: { gradeVersion: 1, publishedVersion: 1, publishedAt: new Date() } });
  }
  await loginViaUi(page, fx.student.code, fx.student.password);
  await page.goto('/tien-trinh-hoc-tap');
  await expect(page.getByRole('main')).toContainText('6 / 130 tín chỉ');
  await expectNoHorizontalOverflow(page);
  await page.getByRole('button', { name: 'Công nhận kết quả học tập' }).click();
  await page.getByLabel('Học kỳ', { exact: true }).selectOption({ label: 'HK1 · 2021-2022' });
  const course = page.getByLabel('Môn học (tùy chọn)');
  await expect(course.locator('option')).toHaveCount(2);
  await course.selectOption({ index: 1 });
  await expectNoHorizontalOverflow(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tải kết quả (PDF)' }).click();
  expect(await (await download).failure()).toBeNull();
  await logoutViaUi(page);
  await loginViaUi(page, fx.teacher.code, fx.teacher.password);
  await page.goto('/lop-hanh-chinh');
  await page.getByRole('button').filter({ hasText: fx.student.code }).click();
  await expect(page.getByRole('dialog')).toContainText('6 / 130 tín chỉ');
  await expectNoHorizontalOverflow(page);
  errors.assertClean();
  errors.detach();
});
