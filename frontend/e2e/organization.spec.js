import { test, expect, loginViaUi, logoutViaUi, expectNoHorizontalOverflow, attachErrorWatchers } from './fixtures.js';

test('Tạo cơ cấu đào tạo, phân công đúng khoa và tra cứu lớp hành chính', async ({ page, fx }) => {
  const errors = attachErrorWatchers(page);
  const course = await fx.createClass();
  const code = fx.namespace;
  await loginViaUi(page, fx.admin.code, fx.admin.password);
  await page.goto('/quan-tri/to-chuc');
  const dialog = page.getByRole('dialog');
  const tab = name => page.getByRole('tab', { name, exact: true }).click();
  const field = name => dialog.getByRole(['Mã', 'Tên', 'Khóa sinh viên'].includes(name) ? 'textbox' : 'combobox', { name, exact: true });
  const save = async path => {
    const response = page.waitForResponse(res =>
      res.url().endsWith('/api/organization/' + path) && ['POST', 'PUT'].includes(res.request().method())
    );
    await dialog.getByRole('button', { name: 'Lưu', exact: true }).click();
    const result = await response;
    const body = await result.json();
    expect(result.ok(), body.message).toBeTruthy();
    if (path === 'faculties') fx.trackFaculty(body.id);
    await expect(dialog).toBeHidden();
    return body.id;
  };

  await page.getByRole('button', { name: 'Thêm khoa' }).click();
  await field('Mã').fill(code);
  await field('Tên').fill('Khoa ' + code);
  await expectNoHorizontalOverflow(page);
  const faculty = await save('faculties');
  await tab('Ngành');
  await page.getByRole('button', { name: 'Thêm ngành' }).click();
  await field('Mã').fill(code);
  await field('Tên').fill('Ngành ' + code);
  await field('Khoa').selectOption(faculty);
  const major = await save('majors');

  await tab('Bộ môn');
  await page.getByRole('button', { name: 'Thêm bộ môn' }).click();
  await field('Mã').fill(code);
  await field('Tên').fill('Bộ môn ' + code);
  await field('Khoa').selectOption(faculty);
  const department = await save('departments');

  await page.getByRole('button', { name: 'Thêm bộ môn' }).click();
  await field('Mã').fill(code + '2');
  await field('Tên').fill('CSDL ' + code);
  await field('Khoa').selectOption(faculty);
  await save('departments');

  await tab('Giảng viên');
  await page.getByRole('button', { name: 'Phân công ' + fx.teacher.code, exact: true }).click();
  await field('Khoa').selectOption(faculty);
  await dialog.getByRole('checkbox', { name: 'Bộ môn ' + code }).check();
  await dialog.getByRole('checkbox', { name: 'CSDL ' + code }).check();
  await expectNoHorizontalOverflow(page);
  await save('users/' + fx.teacher.id);
  const instructor = page.getByRole('listitem').filter({ hasText: fx.teacher.code });
  await expect(instructor).toContainText('Bộ môn ' + code);
  await expect(instructor).toContainText('CSDL ' + code);

  await tab('Lớp học phần');
  await page.getByRole('button', { name: 'Phân công ' + course.code, exact: true }).click();
  await field('Khoa').selectOption(faculty);
  await field('Bộ môn').selectOption(department);
  await save('classes/' + course.id);
  await expect(page.getByRole('listitem').filter({ hasText: course.code })).toContainText('Bộ môn ' + code);

  await tab('Lớp hành chính');
  await page.getByRole('button', { name: 'Thêm lớp hành chính' }).click();
  await field('Mã').fill(code);
  await field('Khóa sinh viên').fill('K2026');
  await field('Khoa').selectOption(faculty);
  await field('Ngành').selectOption(major);
  await expect(field('Cố vấn học tập').locator('option')).toHaveCount(2);
  await field('Cố vấn học tập').selectOption(fx.teacher.id);
  const room = await save('homerooms');

  await tab('Sinh viên');
  await page.getByRole('searchbox', { name: 'Tìm theo mã hoặc tên' }).fill(fx.student.code);
  await page.getByRole('button', { name: 'Phân công ' + fx.student.code, exact: true }).click();
  await field('Khoa').selectOption(faculty);
  await field('Ngành').selectOption(major);
  await field('Lớp hành chính').selectOption(room);
  await save('users/' + fx.student.id);
  await expectNoHorizontalOverflow(page);
  await logoutViaUi(page);

  await loginViaUi(page, fx.student.code, fx.student.password);
  await page.goto('/lop-hanh-chinh');
  await expect(page.getByRole('heading', { name: code, exact: true })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(fx.teacher.fullName);
  const roster = page.getByRole('region', { name: /Danh sách sinh viên/ });
  await expect(roster).toContainText(fx.student.code);
  await expectNoHorizontalOverflow(page);
  await page.getByRole('searchbox', { name: 'Tìm sinh viên' }).fill('không tồn tại');
  await expect(roster).toContainText('Không tìm thấy sinh viên phù hợp.');
  await page.goto('/ho-so');
  const unit = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Đơn vị đào tạo' }) });
  await expect(unit).toContainText('Khoa ' + code);
  await expect(unit).toContainText('Ngành ' + code);
  await expectNoHorizontalOverflow(page);
  errors.assertClean();
  errors.detach();
});
