import {
  test,
  expect,
  attachErrorWatchers,
  expectNoHorizontalOverflow,
  loginViaUi,
  logoutViaUi,
  navigateViaShell,
} from './fixtures.js';

const DAY_MS = 86_400_000;

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function vietnamToday() {
  const parts = VN_DATE_FORMATTER.formatToParts(new Date());
  let year = '';
  let month = '';
  let day = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year}-${month}-${day}`;
}

function addDays(dateStr, delta) {
  const time = Date.parse(`${dateStr}T00:00:00.000Z`);
  return new Date(time + delta * DAY_MS).toISOString().slice(0, 10);
}

function weekdayOf(dateStr) {
  const time = Date.parse(`${dateStr}T00:00:00.000Z`);
  return new Date(time).getUTCDay() || 7;
}

function mondayOf(dateStr) {
  return addDays(dateStr, -(weekdayOf(dateStr) - 1));
}

async function apiJson(fx, path, options, expectedStatus = 200) {
  const response = await fx.request(path, options);
  expect(response.status, `API ${options?.method || 'GET'} ${path} thất bại`).toBe(expectedStatus);
  return response.json();
}

function getKpiCard(page, label) {
  const exact = new RegExp(`^${label}$`);
  return page.locator('article').filter({ has: page.locator('p', { hasText: exact }) }).first();
}

async function assertTheme(page, expectedTheme) {
  const expectedBg = expectedTheme === 'dark' ? 'rgb(15, 23, 42)' : 'rgb(248, 250, 252)';
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(expectedTheme);
  await expect.poll(() => page.evaluate(() => document.documentElement.style.colorScheme)).toBe(expectedTheme);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('hoctap-theme'))).toBe(expectedTheme);
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe(expectedBg);
}

test.describe('Lịch học, dashboard, theme và khả năng truy cập R09–R11', () => {
  test('Sinh viên xem trang chủ, lịch tuần, lọc học kỳ, đổi tuần và rút lớp khỏi lịch (R09)', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    const today = vietnamToday();
    const currentWeekStart = mondayOf(today);
    const todayWeekday = weekdayOf(today);
    const startsOn = currentWeekStart;
    const endsOn = addDays(currentWeekStart, 13);
    const suffix = fx.namespace.slice(-6);
    const year1 = '2026-2027';
    const year2 = '2027-2028';
    const sem1 = `HK1-${suffix}`;
    const sem2 = `HK2-${suffix}`;

    const classA = await fx.createClass({
      name: `Cơ sở dữ liệu ${suffix}`,
      academicYear: year1,
      semester: sem1,
      startsOn,
      endsOn,
      isOpen: true,
      slots: [{ weekday: todayWeekday, start: '08:00', end: '09:30' }],
    });
    const classB = await fx.createClass({
      name: `Mạng máy tính ${suffix}`,
      academicYear: year2,
      semester: sem2,
      startsOn,
      endsOn,
      isOpen: true,
      slots: [{ weekday: todayWeekday, start: '10:00', end: '11:30' }],
    });

    const teacherAuth = await fx.login(fx.teacher);
    const studentAuth = await fx.login(fx.student);

    const enrollA = await apiJson(
      fx,
      `/classes/${classA.id}/enrollment`,
      { method: 'POST', token: studentAuth.token },
      201
    );
    await apiJson(
      fx,
      `/classes/${classB.id}/enrollment`,
      { method: 'POST', token: studentAuth.token },
      201
    );

    const session = await apiJson(
      fx,
      `/classes/${classA.id}/sessions`,
      { method: 'POST', token: teacherAuth.token, body: { date: today } },
      201
    );
    await apiJson(
      fx,
      `/classes/${classA.id}/sessions/${session.id}/attendance`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: { version: 0, entries: [{ enrollmentId: enrollA.enrollmentId, status: 'ABSENT' }] },
      },
      200
    );

    const gradebook = await apiJson(
      fx,
      `/classes/${classA.id}/components`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: { version: 1, components: [{ name: 'Cuối kỳ', weight: 100 }] },
      },
      200
    );
    const scored = await apiJson(
      fx,
      `/classes/${classA.id}/scores`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: {
          version: gradebook.version,
          entries: [
            {
              enrollmentId: enrollA.enrollmentId,
              componentId: gradebook.components[0].id,
              value: 8.5,
            },
          ],
        },
      },
      200
    );
    await apiJson(
      fx,
      `/classes/${classA.id}/publications`,
      { method: 'POST', token: teacherAuth.token, body: { version: scored.version } },
      201
    );

    try {
      expect((await fx.request('/auth/logout', { method: 'POST', token: studentAuth.token })).status).toBe(200);
      await loginViaUi(page, fx.student.code, fx.student.password);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
      await expect(page.getByRole('main').getByText(fx.student.fullName).first()).toBeVisible();

      const enrolledSection = page.locator('section[aria-label="Lớp học phần đang học"]');
      await expect(enrolledSection).toContainText(classA.code);
      await expect(enrolledSection).toContainText(classB.code);

      const todaySection = page.locator('section[aria-label="Lịch học hôm nay"]');
      await expect(todaySection).toContainText(classA.code);
      await expect(todaySection).toContainText(classB.code);

      const viewport = page.viewportSize();
      if (viewport.width >= 1024) {
        await page.setViewportSize({ width: 1733, height: 1006 });
        const sidebar = await page.locator('aside[aria-label="Thanh điều hướng"]').boundingBox();
        const account = await page.getByRole('button', { name: 'Menu tài khoản' }).boundingBox();
        expect(sidebar.x).toBe(0);
        expect(1733 - account.x - account.width).toBeLessThanOrEqual(16);
        const columns = page.locator('section[aria-label="Chỉ số học tập nhanh"] > *');
        await expect(columns).toHaveCount(4);
        for (const [index, panel] of [todaySection, page.locator('section[aria-label="Tóm tắt chuyên cần theo lớp"]')].entries()) {
          const track = await columns.nth(index).boundingBox();
          for (const card of [enrolledSection.locator('article').nth(index), panel]) {
            const box = await card.boundingBox();
            expect(box.x).toBeCloseTo(track.x, 0);
            expect(box.width).toBeCloseTo(track.width, 0);
          }
        }
        await expectNoHorizontalOverflow(page);
        await page.setViewportSize(viewport);
      }

      const attendanceSection = page.locator('section[aria-label="Tóm tắt chuyên cần theo lớp"]');
      await expect(attendanceSection).toContainText('1 buổi vắng');

      const notifSection = page.locator('section[aria-label="Thông báo gần đây"]');
      await expect(notifSection).toContainText(classA.code);
      await expectNoHorizontalOverflow(page);

      await navigateViaShell(page, 'Lịch học');
      await expect(page).toHaveURL(/\/thoi-khoa-bieu/);
      await expect(page.getByRole('heading', { name: 'Lịch học', exact: true })).toBeVisible();

      const daySection = page.locator('section[aria-label="Lịch theo ngày"]');
      const weekSection = page.locator('section[aria-label="Lịch tuần từ Thứ 2 đến Chủ nhật"]');

      if (isMobile) {
        await expect(daySection).toContainText(classA.code);
        await expect(daySection).toContainText(classB.code);
        await expectNoHorizontalOverflow(page);

        const fullWeekBtn = page.getByRole('button', { name: 'Cả tuần' });
        await fullWeekBtn.click();
        await expect(fullWeekBtn).toHaveAttribute('aria-pressed', 'true');
      }

      await expect(weekSection).toContainText(classA.code);
      await expect(weekSection).toContainText(classB.code);
      await expectNoHorizontalOverflow(page);

      // Lọc theo năm học và học kỳ.
      await page.getByLabel('Năm học', { exact: true }).selectOption(year1);
      await page.getByLabel('Học kỳ', { exact: true }).selectOption(sem1);
      await expect(weekSection).toContainText(classA.code);
      await expect(weekSection).not.toContainText(classB.code);

      await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
      await expect(weekSection).toContainText(classA.code);
      await expect(weekSection).toContainText(classB.code);

      // Chuyển tuần sau (còn lịch), rồi tuần sau nữa (rỗng) và quay lại hôm nay.
      await page.getByRole('button', { name: 'Tuần sau' }).first().click();
      await expect(weekSection).toContainText(classA.code);
      await expect(page.getByText('Tuần này', { exact: true })).toBeHidden();

      await page.getByRole('button', { name: 'Tuần sau' }).first().click();
      await expect(page.getByText(/Không có ca học trong tuần/)).toBeVisible();
      await page.getByRole('button', { name: 'Quay lại hôm nay' }).click();
      await expect(page.getByText('Tuần này', { exact: true })).toBeVisible();
      await expect(weekSection).toContainText(classA.code);

      // Rút lớp B -> biến mất khỏi lịch học.
      await apiJson(
        fx,
        `/classes/${classB.id}/enrollment`,
        { method: 'DELETE', token: await page.evaluate(() => sessionStorage.getItem('hoctap.token')) },
        200
      );
      await page.reload();
      if (isMobile) {
        await expect(daySection).toContainText(classA.code);
        await expect(daySection).not.toContainText(classB.code);
      } else {
        await expect(weekSection).toContainText(classA.code);
        await expect(weekSection).not.toContainText(classB.code);
      }
      await expectNoHorizontalOverflow(page);

      errors.assertClean();
    } finally {
      errors.detach();
    }
  });

  test('Giảng viên lọc dashboard theo kỳ, tương tác biểu đồ và xem lịch dạy (R09, R10)', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    const today = vietnamToday();
    const currentWeekStart = mondayOf(today);
    const todayWeekday = weekdayOf(today);
    const startsOn = currentWeekStart;
    const endsOn = addDays(currentWeekStart, 13);
    const suffix = fx.namespace.slice(-6);
    const year1 = '2026-2027';
    const year2 = '2027-2028';
    const sem1 = `HK1-${suffix}`;
    const sem2 = `HK2-${suffix}`;

    const otherTeacher = await fx.createUser('TEACHER', { fullName: 'Giảng viên Khác' });
    const student2 = await fx.createUser('STUDENT', { fullName: 'Sinh viên Thứ Hai' });

    const otherClass = await fx.createClass({
      teacherId: otherTeacher.id,
      name: `Lớp Ngoài Quyền ${suffix}`,
      academicYear: year1,
      semester: sem1,
      startsOn,
      endsOn,
      isOpen: true,
      slots: [{ weekday: todayWeekday, start: '07:00', end: '08:00' }],
    });
    const classPass = await fx.createClass({
      teacherId: fx.teacher.id,
      name: `Lớp Đạt ${suffix}`,
      academicYear: year1,
      semester: sem1,
      startsOn,
      endsOn,
      isOpen: true,
      slots: [{ weekday: todayWeekday, start: '08:00', end: '09:30' }],
    });
    const classFail = await fx.createClass({
      teacherId: fx.teacher.id,
      name: `Lớp Chưa Đạt ${suffix}`,
      academicYear: year1,
      semester: sem1,
      startsOn,
      endsOn,
      isOpen: true,
      slots: [{ weekday: todayWeekday, start: '10:00', end: '11:30' }],
    });
    const classOtherTerm = await fx.createClass({
      teacherId: fx.teacher.id,
      name: `Lớp Học Kỳ Khác ${suffix}`,
      academicYear: year2,
      semester: sem2,
      startsOn,
      endsOn,
      isOpen: true,
      slots: [{ weekday: todayWeekday, start: '13:30', end: '15:00' }],
    });

    const teacherAuth = await fx.login(fx.teacher);
    const student1Auth = await fx.login(fx.student);
    const student2Auth = await fx.login(student2);

    const enrollPass = await apiJson(
      fx,
      `/classes/${classPass.id}/enrollment`,
      { method: 'POST', token: student1Auth.token },
      201
    );
    const enrollFail = await apiJson(
      fx,
      `/classes/${classFail.id}/enrollment`,
      { method: 'POST', token: student2Auth.token },
      201
    );
    await apiJson(
      fx,
      `/classes/${classOtherTerm.id}/enrollment`,
      { method: 'POST', token: student1Auth.token },
      201
    );

    // Điểm danh và điểm số cho classPass (đạt, 8.5, có mặt).
    const sessionPass = await apiJson(
      fx,
      `/classes/${classPass.id}/sessions`,
      { method: 'POST', token: teacherAuth.token, body: { date: today } },
      201
    );
    await apiJson(
      fx,
      `/classes/${classPass.id}/sessions/${sessionPass.id}/attendance`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: { version: 0, entries: [{ enrollmentId: enrollPass.enrollmentId, status: 'PRESENT' }] },
      },
      200
    );
    const gbPass = await apiJson(
      fx,
      `/classes/${classPass.id}/components`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: { version: 1, components: [{ name: 'Tổng hợp', weight: 100 }] },
      },
      200
    );
    await apiJson(
      fx,
      `/classes/${classPass.id}/scores`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: {
          version: gbPass.version,
          entries: [
            { enrollmentId: enrollPass.enrollmentId, componentId: gbPass.components[0].id, value: 8.5 },
          ],
        },
      },
      200
    );

    // Điểm danh và điểm số cho classFail (chưa đạt, 3.5, vắng).
    const sessionFail = await apiJson(
      fx,
      `/classes/${classFail.id}/sessions`,
      { method: 'POST', token: teacherAuth.token, body: { date: today } },
      201
    );
    await apiJson(
      fx,
      `/classes/${classFail.id}/sessions/${sessionFail.id}/attendance`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: { version: 0, entries: [{ enrollmentId: enrollFail.enrollmentId, status: 'ABSENT' }] },
      },
      200
    );
    const gbFail = await apiJson(
      fx,
      `/classes/${classFail.id}/components`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: { version: 1, components: [{ name: 'Tổng hợp', weight: 100 }] },
      },
      200
    );
    await apiJson(
      fx,
      `/classes/${classFail.id}/scores`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: {
          version: gbFail.version,
          entries: [
            { enrollmentId: enrollFail.enrollmentId, componentId: gbFail.components[0].id, value: 3.5 },
          ],
        },
      },
      200
    );

    try {
      expect((await fx.request('/auth/logout', { method: 'POST', token: teacherAuth.token })).status).toBe(200);
      await loginViaUi(page, fx.teacher.email, fx.teacher.password);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { name: 'Tổng quan giảng dạy' })).toBeVisible();

      const classSection = page.locator('section[aria-label="Danh sách lớp phụ trách"]');
      await expect(classSection).toContainText(classPass.code);
      await expect(classSection).toContainText(classFail.code);
      await expect(classSection).toContainText(classOtherTerm.code);
      await expect(classSection).not.toContainText(otherClass.code);

      await expect(getKpiCard(page, 'Sĩ số đang học')).toContainText('3');
      await expect(getKpiCard(page, 'Thiếu điểm')).toContainText('1');
      await expect(getKpiCard(page, 'Điểm trung bình')).toContainText('6,0');
      await expect(getKpiCard(page, 'Tỷ lệ đạt')).toContainText('50,0%');

      // Lọc theo năm học và học kỳ.
      await page.getByLabel('Năm học', { exact: true }).selectOption(year1);
      await page.getByLabel('Học kỳ', { exact: true }).selectOption(sem1);
      await expect(getKpiCard(page, 'Sĩ số đang học')).toContainText('2');
      await expect(getKpiCard(page, 'Thiếu điểm')).toContainText('0');
      await expect(classSection).toContainText(classPass.code);
      await expect(classSection).toContainText(classFail.code);
      await expect(classSection).not.toContainText(classOtherTerm.code);

      // Gộp điểm 3,5 vào nhóm 0 đến dưới 4, lọc được bằng bàn phím và bỏ lọc.
      const distribution = page.getByRole('table', { name: /Phổ điểm các lớp phụ trách/ });
      await expect(distribution.getByRole('button')).toHaveCount(6);
      const lowScores = distribution.getByRole('button', { name: /Nhóm điểm 0 đến dưới 4: 1 lượt học/ });
      await expect(lowScores).toContainText('50,0%');
      await lowScores.press('Enter');
      await expect(lowScores).toHaveAttribute('aria-pressed', 'true');
      await expect(classSection).toContainText(classFail.code);
      await expect(classSection).not.toContainText(classPass.code);
      await lowScores.press('Space');
      await expect(classSection).toContainText('Hiển thị 2 / 2 lớp');

      // Tương tác biểu đồ phổ điểm và xóa lọc.
      const bucket8 = page.getByRole('button', { name: /Nhóm điểm 8 đến dưới 9/ });
      await bucket8.click();
      await expect(bucket8).toHaveAttribute('aria-pressed', 'true');
      await expect(classSection).toContainText('Hiển thị 1 / 2 lớp');
      await expect(classSection).toContainText(classPass.code);
      await expect(classSection).not.toContainText(classFail.code);

      await classSection.getByRole('button', { name: 'Xóa lọc' }).click();
      await expect(bucket8).toHaveAttribute('aria-pressed', 'false');
      await expect(classSection).toContainText('Hiển thị 2 / 2 lớp');

      // Tương tác biểu đồ Kết quả học tập bằng bàn phím (Enter).
      const failedBar = page.getByRole('button', { name: /^Chưa đạt:/ });
      await failedBar.focus();
      await page.keyboard.press('Enter');
      await expect(failedBar).toHaveAttribute('aria-pressed', 'true');
      await expect(classSection).toContainText(classFail.code);
      await expect(classSection).not.toContainText(classPass.code);
      await classSection.getByRole('button', { name: 'Xóa lọc' }).click();

      // Tương tác biểu đồ Chuyên cần.
      const absentBar = page.getByRole('button', { name: /^Vắng:/ });
      await absentBar.click();
      await expect(absentBar).toHaveAttribute('aria-pressed', 'true');
      await expect(classSection).toContainText(classFail.code);
      await expect(classSection).not.toContainText(classPass.code);
      await classSection.getByRole('button', { name: 'Xóa lọc' }).click();

      // Xóa lọc học kỳ -> hiện lại đủ 3 lớp.
      await page.getByRole('button', { name: 'Xóa lọc học kỳ' }).click();
      await expect(classSection).toContainText('Hiển thị 3 / 3 lớp');
      await expect(classSection).toContainText(classOtherTerm.code);
      await expectNoHorizontalOverflow(page);

      // Lịch giảng dạy của giảng viên.
      await navigateViaShell(page, 'Lịch dạy');
      await expect(page).toHaveURL(/\/thoi-khoa-bieu/);
      await expect(page.getByRole('heading', { name: 'Lịch giảng dạy' })).toBeVisible();
      const activeSchedule = isMobile
        ? page.locator('section[aria-label="Lịch theo ngày"]')
        : page.locator('section[aria-label="Lịch tuần từ Thứ 2 đến Chủ nhật"]');
      await expect(activeSchedule).toContainText(classPass.code);
      await expect(activeSchedule).not.toContainText(otherClass.code);

      await page.getByRole('button', { name: 'Tuần sau' }).first().click();
      await page.getByRole('button', { name: 'Tuần sau' }).first().click();
      await expect(page.getByText(/Không có ca giảng dạy trong tuần/)).toBeVisible();
      await page.getByRole('button', { name: 'Quay lại hôm nay' }).click();
      await expect(activeSchedule).toContainText(classPass.code);
      await expectNoHorizontalOverflow(page);

      errors.assertClean();
    } finally {
      errors.detach();
    }
  });

  test('Admin lọc dashboard theo kỳ, tương tác biểu đồ và chuyển tới màn quản lý (R10)', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    const suffix = fx.namespace.slice(-6);
    const year1 = '2028-2029';
    const year2 = '2029-2030';
    const sem1 = `HK1-${suffix}`;
    const sem2 = `HK2-${suffix}`;

    const openPublished = await fx.createClass({
      name: `Lớp Mở Công Bố ${suffix}`,
      academicYear: year1,
      semester: sem1,
      isOpen: true,
    });
    const closedUnpublished = await fx.createClass({
      name: `Lớp Đóng Chưa Công Bố ${suffix}`,
      academicYear: year1,
      semester: sem1,
      isOpen: false,
    });
    const otherTermClass = await fx.createClass({
      name: `Lớp Kỳ Khác ${suffix}`,
      academicYear: year2,
      semester: sem2,
      isOpen: true,
    });

    const teacherAuth = await fx.login(fx.teacher);
    const studentAuth = await fx.login(fx.student);
    const enroll = await apiJson(
      fx,
      `/classes/${openPublished.id}/enrollment`,
      { method: 'POST', token: studentAuth.token },
      201
    );
    const gb = await apiJson(
      fx,
      `/classes/${openPublished.id}/components`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: { version: 1, components: [{ name: 'Cuối kỳ', weight: 100 }] },
      },
      200
    );
    const scored = await apiJson(
      fx,
      `/classes/${openPublished.id}/scores`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: {
          version: gb.version,
          entries: [{ enrollmentId: enroll.enrollmentId, componentId: gb.components[0].id, value: 8 }],
        },
      },
      200
    );
    await apiJson(
      fx,
      `/classes/${openPublished.id}/publications`,
      { method: 'POST', token: teacherAuth.token, body: { version: scored.version } },
      201
    );

    try {
      await loginViaUi(page, fx.admin.email, fx.admin.password);
      await expect(page).toHaveURL(/\/quan-tri$/);
      await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible();

      const totalUsersCard = getKpiCard(page, 'Tổng tài khoản');
      await expect(totalUsersCard).toContainText('Toàn hệ thống, không phụ thuộc học kỳ');
      // Tài khoản của các worker khác được tạo và dọn giữa hai lần tải.
      // So sánh với tổng ba vai trò tại cùng thời điểm phản hồi của kỳ đã lọc.
      const filteredResponse = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname === '/api/dashboard' && url.searchParams.get('semester') === sem1;
      });
      await page.getByLabel('Năm học', { exact: true }).selectOption(year1);
      await page.getByLabel('Học kỳ', { exact: true }).selectOption(sem1);

      const { usersByRole } = await (await filteredResponse).json();
      const total = usersByRole.STUDENT + usersByRole.TEACHER + usersByRole.ADMIN;
      await expect(totalUsersCard.locator('p').nth(1)).toHaveText(String(total));
      await expect(getKpiCard(page, 'Lớp học phần')).toContainText('2');
      await expect(getKpiCard(page, 'Lớp đang mở')).toContainText('1');
      await expect(getKpiCard(page, 'Lớp từng công bố điểm')).toContainText('1');

      const listSection = page.locator('section[aria-label="Danh sách lớp học phần tổng hợp"]');
      const rows = listSection.locator(isMobile ? 'article' : 'tbody tr');
      await expect(rows).toHaveCount(2);
      await expect(listSection).toContainText(openPublished.code);
      await expect(listSection).toContainText(closedUnpublished.code);
      await expect(listSection).not.toContainText(otherTermClass.code);

      // Lọc theo biểu đồ Trạng thái mở đăng ký.
      const openBar = page.getByRole('button', { name: /^Đang mở đăng ký:/ });
      await openBar.click();
      await expect(openBar).toHaveAttribute('aria-pressed', 'true');
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText(openPublished.code);
      await listSection.getByRole('button', { name: 'Xóa lọc' }).click();
      await expect(rows).toHaveCount(2);

      // Lọc theo biểu đồ Tiến độ công bố điểm bằng phím Space.
      const publishedBar = page.getByRole('button', { name: /^Đã công bố:/ });
      await publishedBar.focus();
      await page.keyboard.press('Space');
      await expect(publishedBar).toHaveAttribute('aria-pressed', 'true');
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText(openPublished.code);
      await listSection.getByRole('button', { name: 'Xóa lọc' }).click();
      await expect(rows).toHaveCount(2);
      await expectNoHorizontalOverflow(page);

      // Tương tác biểu đồ Tài khoản theo vai trò -> mở danh sách tài khoản đã lọc.
      const teacherRoleBar = page.getByRole('button', { name: /^Giảng viên:/ });
      await teacherRoleBar.click();
      await expect(teacherRoleBar).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText('Đã chọn nhóm Giảng viên.')).toBeVisible();
      await page.getByRole('link', { name: 'Mở danh sách tài khoản' }).click();
      await expect(page).toHaveURL(/\/quan-tri\/tai-khoan\?role=TEACHER/);
      await expect(page.getByRole('heading', { name: 'Quản lý tài khoản' })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      // Quay lại dashboard và mở quản lý phân công kèm bộ lọc học kỳ.
      await page.goto(`/quan-tri?academicYear=${encodeURIComponent(year1)}&semester=${encodeURIComponent(sem1)}`);
      await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible();
      await page.getByRole('link', { name: 'Mở quản lý phân công' }).click();
      await expect(page).toHaveURL(new RegExp(`/quan-tri/lop-hoc-phan\?.*academicYear=${year1}`));
      await expect(page.getByRole('heading', { name: 'Phân công lớp học phần' })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      errors.assertClean();
    } finally {
      errors.detach();
    }
  });

  test('Hai theme qua reload, Tab/focus, reduced motion, lỗi mạng phục hồi và cách ly phiên đổi người (R11)', async ({ page, fx }) => {
    const errors = attachErrorWatchers(page);
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    const today = vietnamToday();
    const currentWeekStart = mondayOf(today);
    const todayWeekday = weekdayOf(today);
    const startsOn = currentWeekStart;
    const endsOn = addDays(currentWeekStart, 13);
    const suffix = fx.namespace.slice(-6);

    const studentA = await fx.createUser('STUDENT', { fullName: `Nguyễn Riêng A ${suffix}` });
    const studentB = await fx.createUser('STUDENT', { fullName: `Trần Riêng B ${suffix}` });
    const classA = await fx.createClass({
      name: `Học phần Riêng A ${suffix}`,
      startsOn,
      endsOn,
      isOpen: true,
      slots: [{ weekday: todayWeekday, start: '08:00', end: '09:30' }],
    });
    const classB = await fx.createClass({
      name: `Học phần Riêng B ${suffix}`,
      startsOn,
      endsOn,
      isOpen: true,
      slots: [{ weekday: todayWeekday, start: '10:00', end: '11:30' }],
    });

    const authA = await fx.login(studentA);
    const authB = await fx.login(studentB);
    await apiJson(fx, `/classes/${classA.id}/enrollment`, { method: 'POST', token: authA.token }, 201);
    await apiJson(fx, `/classes/${classB.id}/enrollment`, { method: 'POST', token: authB.token }, 201);

    const isDashboardUrl = url => url.pathname.replace(/\/$/, '') === '/api/dashboard';
    const isTimetableUrl = url => url.pathname.replace(/\/$/, '') === '/api/timetable';

    try {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await loginViaUi(page, studentA.email, studentA.password);
      await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
      await expect(page.locator('section[aria-label="Lớp học phần đang học"]')).toContainText(classA.code);

      // Kiểm tra prefers-reduced-motion: reduce tắt transition và animation.
      const motionState = await page.evaluate(() => {
        const btn = document.querySelector('button');
        const style = btn ? getComputedStyle(btn) : null;
        return {
          matches: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          transitionDuration: style?.transitionDuration,
          animationName: style?.animationName,
        };
      });
      expect(motionState.matches).toBe(true);
      expect(motionState.transitionDuration).toBe('0s');
      expect(motionState.animationName).toBe('none');

      // Kiểm tra cả hai theme tối và sáng qua reload, không tràn ngang.
      const themeButton = page.getByRole('button', { name: /Chuyển sang giao diện (tối|sáng)/i });
      const initialTheme = await page.evaluate(() => document.documentElement.dataset.theme);
      const firstTarget = initialTheme === 'dark' ? 'light' : 'dark';
      const secondTarget = firstTarget === 'dark' ? 'light' : 'dark';

      await themeButton.click();
      await assertTheme(page, firstTarget);
      await expectNoHorizontalOverflow(page);
      await page.reload();
      await assertTheme(page, firstTarget);
      await expectNoHorizontalOverflow(page);

      await themeButton.click();
      await assertTheme(page, secondTarget);
      await expectNoHorizontalOverflow(page);
      await page.reload();
      await assertTheme(page, secondTarget);
      await expectNoHorizontalOverflow(page);

      // Kiểm tra Tab tới liên kết Bỏ qua điều hướng và Escape trả focus.
      await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
      await page.keyboard.press('Tab');
      const skipLink = page.getByRole('link', { name: 'Bỏ qua điều hướng' });
      await expect(skipLink).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/#main-content$/);

      const drawerTrigger = page.getByRole('button', { name: 'Mở menu điều hướng' });
      if (await drawerTrigger.isVisible()) {
        await drawerTrigger.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
        await expect(drawerTrigger).toBeFocused();
      } else {
        const accountTrigger = page.getByRole('button', { name: 'Menu tài khoản' });
        await accountTrigger.click();
        await expect(page.getByRole('menuitem', { name: 'Hồ sơ cá nhân' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menuitem', { name: 'Hồ sơ cá nhân' })).toBeHidden();
        await expect(accountTrigger).toBeFocused();
      }

      // Lỗi mạng trên dashboard -> hiển thị lỗi tiếng Việt, thử lại và phục hồi.
      await page.route(isDashboardUrl, route => route.abort('failed'));
      await page.reload();
      const dashAlert = page.getByRole('alert');
      await expect(dashAlert).toContainText('Không thể tải dữ liệu', { timeout: 12000 });
      await page.unroute(isDashboardUrl);
      await page.getByRole('button', { name: 'Thử lại' }).click();
      await expect(page.locator('section[aria-label="Lớp học phần đang học"]')).toContainText(classA.code);

      // Lỗi mạng trên thời khóa biểu -> hiển thị lỗi, thử lại và phục hồi.
      await page.route(isTimetableUrl, route => route.abort('failed'));
      await page.goto('/thoi-khoa-bieu');
      await expect(page.getByRole('alert')).toContainText('Không thể tải dữ liệu', { timeout: 12000 });
      await page.unroute(isTimetableUrl);
      await page.getByRole('button', { name: 'Thử lại' }).click();
      const activeSchedule = isMobile
        ? page.locator('section[aria-label="Lịch theo ngày"]')
        : page.locator('section[aria-label="Lịch tuần từ Thứ 2 đến Chủ nhật"]');
      await expect(activeSchedule).toContainText(classA.code);

      // Đổi người dùng: đăng xuất sinh viên A, đăng nhập sinh viên B -> không còn dữ liệu riêng của A.
      await logoutViaUi(page);
      await loginViaUi(page, studentB.code, studentB.password);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('main').getByText(studentB.fullName).first()).toBeVisible();
      await expect(page.locator('section[aria-label="Lớp học phần đang học"]')).toContainText(classB.code);
      await expect(page.locator('body')).not.toContainText(classA.code);
      await expect(page.locator('body')).not.toContainText(classA.name);
      await expect(page.locator('body')).not.toContainText(studentA.fullName);
      await expectNoHorizontalOverflow(page);

      await page.goto('/thoi-khoa-bieu');
      await expect(activeSchedule).toContainText(classB.code);
      await expect(page.locator('body')).not.toContainText(classA.code);
      await expectNoHorizontalOverflow(page);

      errors.assertClean({ allowNetworkErrors: true });
    } finally {
      await page.unroute(isDashboardUrl);
      await page.unroute(isTimetableUrl);
      errors.detach();
    }
  });
});
