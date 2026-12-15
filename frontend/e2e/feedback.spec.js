import { test, expect, loginViaUi, expectNoHorizontalOverflow, attachErrorWatchers } from './fixtures.js';

test('Sinh viên gửi báo cáo có tệp cho bộ môn, giảng viên trả lời và sinh viên lọc kết quả', async ({ page, context, fx }) => {
  const faculty = await fx.prisma.faculty.create({ data: { code: fx.namespace, name: 'Khoa kiểm thử' } });
  fx.trackFaculty(faculty.id);
  const department = await fx.prisma.department.create({
    data: { facultyId: faculty.id, code: fx.namespace, name: 'Bộ môn thử nghiệm' },
  });
  await fx.prisma.user.update({
    where: { id: fx.teacher.id }, data: { facultyId: faculty.id, departments: { connect: { id: department.id } } },
  });
  const errors = attachErrorWatchers(page);
  await loginViaUi(page, fx.student.code, fx.student.password);
  await page.goto('/phan-hoi');
  await page.getByRole('button', { name: 'Thêm mới' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tiêu đề').fill(fx.namespace);
  await dialog.getByLabel('Chủ đề').selectOption('Báo cáo sự cố');
  await dialog.getByLabel('Bộ phận xử lý').selectOption('DEPARTMENT:' + department.id);
  await dialog.getByLabel('Nội dung phản hồi').fill('Thời khóa biểu bị trùng giờ');
  await dialog.getByLabel('Tệp đính kèm').setInputFiles({
    name: 'lich.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await expectNoHorizontalOverflow(page);
  await dialog.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.getByText('Đã gửi phản hồi đến bộ phận xử lý.')).toBeVisible();
  await expect(page.getByText(fx.namespace, { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const item = await fx.prisma.feedback.findFirstOrThrow({ where: { authorId: fx.student.id } });
  const receiver = await context.newPage();
  const teacherErrors = attachErrorWatchers(receiver);
  await loginViaUi(receiver, fx.teacher.code, fx.teacher.password);
  await receiver.goto('/thong-bao');
  await receiver.getByRole('button', { name: 'Xem phản hồi' }).click();
  await expect(receiver).toHaveURL('/phan-hoi?id=' + item.id);
  const incoming = receiver.getByRole('dialog');
  await expect(incoming).toContainText('lich.pdf');
  await incoming.getByLabel('Nội dung trả lời').fill('Lịch học đã được điều chỉnh');
  await incoming.getByRole('button', { name: 'Gửi trả lời' }).click();
  await expect(receiver.getByText('Đã gửi câu trả lời cho người phản hồi.')).toBeVisible();
  await expectNoHorizontalOverflow(receiver);
  await page.reload();
  await page.getByRole('button', { name: 'Đã trả lời' }).click();
  await page.getByLabel('Tìm phản hồi').fill(fx.namespace);
  await page.getByRole('button', { name: 'Chi tiết' }).click();
  await expect(dialog).toContainText('Lịch học đã được điều chỉnh');
  errors.assertClean();
  teacherErrors.assertClean();
  errors.detach();
  teacherErrors.detach();
});
