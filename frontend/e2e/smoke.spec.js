import { randomBytes } from 'node:crypto';
import {
  test,
  expect,
  attachErrorWatchers,
  expectNoHorizontalOverflow,
  loginViaUi,
  navigateViaShell,
  logoutViaUi,
} from './fixtures.js';

test.describe('Luồng dọc R01–R04 và kiểm tra giao diện cơ bản', () => {
  test('Tạo mở lớp, tự đăng ký sinh viên, tìm đăng ký, tải lại, rút/đăng ký lại, logout và bảo vệ URL', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    const classCode = `${fx.namespace}_E2E1`;
    const className = `Lập trình Web ${fx.namespace}`;
    const studentCode = `${fx.namespace}_SV1`;
    const studentName = 'Nguyễn Minh Anh';
    const studentEmail = `${fx.namespace.toLowerCase()}_sv1@example.test`;
    const studentPassword = randomBytes(12).toString('base64url');

    try {
      // Khách truy cập URL cần đăng nhập phải chuyển về /dang-nhap.
      await page.goto('/giang-day/lop');
      await expect(page).toHaveURL(/\/dang-nhap$/);
      await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      // Giảng viên đăng nhập, tạo lớp mới và mở đăng ký.
      await loginViaUi(page, fx.teacher.code, fx.teacher.password);
      await expect(page.getByRole('heading', { name: 'Tổng quan giảng dạy' })).toBeVisible();
      await navigateViaShell(page, 'Lớp dạy');
      await expect(page.getByRole('heading', { name: 'Lớp giảng dạy' })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await page.getByRole('button', { name: 'Tạo lớp học phần' }).first().click();
      const createDialog = page.getByRole('dialog');
      await expect(createDialog.getByRole('heading', { name: 'Tạo lớp học phần mới' })).toBeVisible();

      await createDialog.getByLabel(/Mã lớp học phần/i).fill(classCode);
      await createDialog.getByLabel(/Sĩ số tối đa/i).fill('2');
      await createDialog.getByLabel(/Tên học phần/i).fill(className);
      await createDialog.getByLabel(/^Học kỳ/i).fill('HK1');
      await createDialog.getByLabel(/^Năm học/i).fill('2026-2027');
      await createDialog.getByLabel(/Ngày bắt đầu/i).fill('2026-09-01');
      await createDialog.getByLabel(/Ngày kết thúc/i).fill('2026-12-31');
      await createDialog.locator('select[name="slots[0].weekday"]').selectOption('2');
      await createDialog.locator('input[name="slots[0].start"]').fill('08:00');
      await createDialog.locator('input[name="slots[0].end"]').fill('10:00');
      await createDialog.getByRole('button', { name: 'Tạo lớp học phần' }).click();
      await expect(createDialog.getByText('Vui lòng nhập số tín chỉ.')).toBeVisible();
      await createDialog.getByLabel(/Số tín chỉ/i).fill('3');
      await createDialog.getByRole('button', { name: 'Tạo lớp học phần' }).click();

      await expect(page.getByText(`Đã tạo lớp ${classCode}`)).toBeVisible();
      const teacherCard = page.locator('article').filter({ hasText: classCode });
      await expect(teacherCard).toBeVisible();
      await expect(teacherCard).toContainText('Đã đóng');
      await expect(teacherCard).toContainText('0/2');
      await expect(teacherCard).toContainText('3 tín chỉ');

      await teacherCard.getByRole('link', { name: 'Quản lý lớp' }).click();
      await expect(page).toHaveURL(/\/giang-day\/lop\//);
      await expect(page.getByRole('heading', { name: className })).toBeVisible();
      await expect(page.getByText('Đã đóng đăng ký').first()).toBeVisible();

      await page.getByRole('button', { name: 'Mở đăng ký' }).click();
      await expect(page.getByText('Đang mở đăng ký').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Đóng đăng ký' })).toBeVisible();

      await page.reload();
      await expect(page.getByText('Đang mở đăng ký').first()).toBeVisible();
      const classId = page.url().split('/giang-day/lop/')[1].split('?')[0];
      await expectNoHorizontalOverflow(page);

      await logoutViaUi(page);

      // Sinh viên tự đăng ký và chờ quản trị viên duyệt.
      const major = await fx.createMajor();
      await page.getByRole('link', { name: 'Đăng ký sinh viên' }).click();
      await expect(page).toHaveURL(/\/dang-ky$/);
      await expect(page.getByRole('heading', { name: 'Đăng ký sinh viên' })).toBeVisible();

      await page.getByLabel(/Ngành đào tạo/i).selectOption(major.id);
      await page.getByLabel(/Mã số sinh viên/i).fill(studentCode);
      await page.getByLabel(/Họ và tên/i).fill(studentName);
      await page.getByLabel(/^Email/i).fill(studentEmail);
      await page.getByLabel(/^Mật khẩu/i).fill(studentPassword);
      await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();

      await expect(page.getByText(/Đã gửi đăng ký/)).toBeVisible();
      await loginViaUi(page, fx.admin.code, fx.admin.password);
      await page.goto('/quan-tri/tai-khoan');
      await expect(page.getByRole('region', { name: 'Chờ duyệt' })).toContainText(studentCode);
      await page.getByLabel('Trạng thái', { exact: true }).selectOption('PENDING');
      await page.getByRole('main').getByRole('searchbox').fill(studentCode);
      await page.getByRole('main').getByRole('searchbox').press('Enter');
      const account = page.locator('tr:visible, article:visible').filter({ hasText: studentCode });
      await account.getByRole('button', { name: 'Xét duyệt' }).click();
      await page.getByRole('button', { name: 'Duyệt tài khoản' }).click();
      await expect(page.getByText('Đã duyệt ' + studentCode + '.')).toBeVisible();
      await logoutViaUi(page);
      await loginViaUi(page, studentCode, studentPassword);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();

      // Bảo vệ URL sai vai trò với sinh viên.
      await page.goto('/quan-tri/tai-khoan');
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập');
      await page.goto('/giang-day/lop');
      await expect(page.getByRole('alert')).toContainText('Không có quyền truy cập');

      // Sinh viên tìm lớp, đăng ký và tải lại để kiểm tra sĩ số.
      await page.goto('/tim-lop');
      await expect(page.getByRole('heading', { name: 'Tìm lớp học phần' })).toBeVisible();
      await page.getByLabel(/Tìm theo mã hoặc tên học phần/i).fill(classCode);
      await page.getByRole('button', { name: 'Tìm kiếm' }).click();

      const catalogCard = page.locator('article').filter({ hasText: classCode });
      await expect(catalogCard).toBeVisible();
      await expect(catalogCard).toContainText(className);
      await expect(catalogCard).toContainText('0/2');
      await expectNoHorizontalOverflow(page);

      await catalogCard.getByRole('button', { name: 'Đăng ký lớp' }).click();
      const enrollDialog = page.getByRole('dialog');
      await expect(enrollDialog).toContainText(`Xác nhận đăng ký lớp ${classCode}`);
      await enrollDialog.getByRole('button', { name: 'Xác nhận đăng ký', exact: true }).click();

      await expect(page.getByText(`Đã đăng ký lớp ${classCode}`)).toBeVisible();
      await expect(catalogCard).toContainText('Đang học');
      await expect(catalogCard).toContainText('1/2');

      await page.reload();
      await expect(catalogCard).toBeVisible();
      await expect(catalogCard).toContainText('Đang học');
      await expect(catalogCard).toContainText('1/2');

      // Kiểm tra lớp của tôi, rút lớp và đăng ký lại.
      await page.goto('/lop-cua-toi');
      await page.reload();
      const mineCard = page.locator('article').filter({ hasText: classCode });
      await expect(mineCard).toBeVisible();
      await expect(mineCard).toContainText(className);
      await expect(mineCard).toContainText('1/2');

      await mineCard.getByRole('button', { name: 'Rút lớp' }).click();
      const withdrawDialog = page.getByRole('dialog');
      await expect(withdrawDialog).toContainText(`Xác nhận rút lớp ${classCode}`);
      await withdrawDialog.getByRole('button', { name: 'Xác nhận rút lớp', exact: true }).click();
      await expect(page.getByText(`Đã rút khỏi lớp ${classCode}`)).toBeVisible();

      await page.goto(`/tim-lop?q=${encodeURIComponent(classCode)}`);
      await expect(catalogCard).toBeVisible();
      await expect(catalogCard).toContainText('0/2');
      await catalogCard.getByRole('button', { name: 'Đăng ký lớp' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận đăng ký', exact: true }).click();
      await expect(catalogCard).toContainText('Đang học');
      await expect(catalogCard).toContainText('1/2');

      await logoutViaUi(page);

      // Sau khi đăng xuất, truy cập lại trang bảo vệ phải về /dang-nhap.
      await page.goto('/lop-cua-toi');
      await expect(page).toHaveURL(/\/dang-nhap$/);

      // Giảng viên đăng nhập lại, tải lại trang danh sách sinh viên thấy đúng tên và sĩ số.
      await loginViaUi(page, fx.teacher.email, fx.teacher.password);
      await page.goto(`/giang-day/lop/${classId}?tab=students`);
      await page.reload();
      await expect(page.getByText('1/2').first()).toBeVisible();
      const rosterRow = page
        .locator(isMobile ? 'section[aria-label="Danh sách sinh viên"] li' : 'tbody tr')
        .filter({ hasText: studentCode })
        .first();
      await expect(rosterRow).toBeVisible();
      await expect(rosterRow).toContainText(studentName);
      await expect(rosterRow).toContainText('Đang học');
      await expectNoHorizontalOverflow(page);

      errors.assertClean();
    } finally {
      errors.detach();
    }
  });

  test('Ghi nhớ theme sáng/tối qua reload, điều hướng bàn phím và giảm chuyển động', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const course = await fx.createClass({ isOpen: true });

    try {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/dang-nhap');
      await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();

      const initialTheme = await page.evaluate(() => document.documentElement.dataset.theme);
      const expectedTheme = initialTheme === 'dark' ? 'light' : 'dark';

      await page.getByRole('button', { name: /Chuyển sang giao diện (tối|sáng)/i }).click();
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(expectedTheme);
      await expect.poll(() => page.evaluate(() => localStorage.getItem('hoctap-theme'))).toBe(expectedTheme);

      await page.reload();
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(expectedTheme);

      await page.getByRole('button', { name: /Chuyển sang giao diện (tối|sáng)/i }).click();
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(initialTheme);

      // Điều hướng bằng Tab và gửi biểu mẫu đăng nhập bằng Enter.
      const identifierInput = page.getByLabel(/Email hoặc mã số/i);
      const passwordInput = page.getByLabel(/^Mật khẩu/i);
      await identifierInput.click();
      await identifierInput.fill(fx.student.code);
      await page.keyboard.press('Tab');
      await expect(passwordInput).toBeFocused();
      await passwordInput.fill(fx.student.password);
      await page.keyboard.press('Enter');

      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();

      // Đóng hộp thoại xác nhận đăng ký bằng phím Escape.
      await page.goto(`/tim-lop?q=${encodeURIComponent(course.code)}`);
      const card = page.locator('article').filter({ hasText: course.code });
      await expect(card).toBeVisible();
      await card.getByRole('button', { name: 'Đăng ký lớp' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      const reducedMotion = await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      expect(reducedMotion).toBe(true);
      await expectNoHorizontalOverflow(page);

      errors.assertClean();
    } finally {
      errors.detach();
    }
  });

  test('Hiển thị lỗi API tiếng Việt và cho phép thử lại khi máy chủ lỗi', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const isClassListUrl = url => url.pathname.replace(/\/$/, '') === '/api/classes';

    try {
      await page.goto('/dang-nhap');
      await page.getByLabel(/Email hoặc mã số/i).fill(fx.student.email);
      await page.getByLabel(/^Mật khẩu/i).fill('SaiMatKhau123!');
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await expect(page.getByRole('alert')).toBeVisible();
      await expect(page).toHaveURL(/\/dang-nhap$/);

      await loginViaUi(page, fx.student.email, fx.student.password);
      await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();

      await page.route(isClassListUrl, async route => {
        if (route.request().method() !== 'GET') {
          await route.fallback();
          return;
        }

        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Máy chủ đang bận, vui lòng thử lại.', code: 'INTERNAL' }),
        });
      });

      await page.goto('/tim-lop');
      const alert = page.getByRole('alert');
      await expect(alert).toContainText('Không thể tải dữ liệu', { timeout: 12000 });
      await expect(alert).toContainText('Máy chủ đang bận, vui lòng thử lại.');

      await page.unroute(isClassListUrl);
      await page.getByRole('button', { name: 'Thử lại' }).click();
      await expect(page.getByText(/Hiển thị \d+ lớp học phần/)).toBeVisible();
      await expectNoHorizontalOverflow(page);

      errors.assertClean({ allowNetworkErrors: true });
    } finally {
      await page.unroute(isClassListUrl);
      errors.detach();
    }
  });
});
