import { test, expect, loginViaUi, expectNoHorizontalOverflow } from './fixtures.js';

async function draft(fx) {
  const course = await fx.createClass({ isOpen: true });

  const { token: studentToken } = await fx.login(fx.student);
  const enrollRes = await fx.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentToken,
  });
  expect(enrollRes.status).toBe(201);
  const { enrollmentId } = await enrollRes.json();
  expect(enrollmentId).toBeTruthy();

  const { token: teacherToken } = await fx.login(fx.teacher);

  const compRes = await fx.request(`/classes/${course.id}/components`, {
    method: 'PUT',
    token: teacherToken,
    body: {
      version: 1,
      components: [{ name: 'Thi', weight: 100 }],
    },
  });
  expect(compRes.status).toBe(200);
  const compBody = await compRes.json();
  expect(compBody.version).toBe(2);
  const componentId = compBody.components[0].id;
  expect(componentId).toBeTruthy();

  const scoreRes = await fx.request(`/classes/${course.id}/scores`, {
    method: 'PUT',
    token: teacherToken,
    body: {
      version: 2,
      entries: [{ enrollmentId, componentId, value: 8 }],
    },
  });
  expect(scoreRes.status).toBe(200);
  const scoreBody = await scoreRes.json();
  expect(scoreBody.version).toBe(3);

  const beforeRes = await fx.request(`/classes/${course.id}/results`, {
    method: 'GET',
    token: studentToken,
  });
  expect(beforeRes.status).toBe(200);
  expect((await beforeRes.json()).publication).toBeNull();

  return { course, teacherToken, studentToken };
}

test('Máy chủ tự công bố cho sinh viên dù giảng viên đã thoát', async ({ fx }) => {
  const { course, teacherToken, studentToken } = await draft(fx);
  const scheduledAt = new Date(Date.now() + 2000).toISOString();
  const scheduleRes = await fx.request(`/classes/${course.id}/publication-schedule`, {
    method: 'PUT',
    token: teacherToken,
    body: {
      version: 3,
      scheduledAt,
    },
  });
  expect(scheduleRes.status).toBe(200);

  expect((await fx.request('/auth/logout', { method: 'POST', token: teacherToken })).status).toBe(200);
  await expect
    .poll(
      async () => {
        const res = await fx.request(`/classes/${course.id}/results`, {
          method: 'GET',
          token: studentToken,
        });
        if (res.status !== 200) return null;
        return (await res.json()).publication?.finalScore;
      },
      { timeout: 12_000, intervals: [500, 1000] }
    )
    .toBe(8);
});

test('Giảng viên hẹn giờ, đổi và hủy lịch ở bảng điểm', async ({ page, fx }) => {
  const { course, teacherToken } = await draft(fx);
  await fx.request('/auth/logout', { method: 'POST', token: teacherToken });
  await loginViaUi(page, fx.teacher.code, fx.teacher.password);
  await page.goto('/giang-day/lop/' + course.id + '?tab=grades');
  for (const [button, time] of [['Hẹn giờ công bố', '09:15'], ['Đổi lịch', '16:30']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    const day = new Date(Date.now() + 172800000).toISOString().slice(0, 10);
    await page.getByLabel('Thời gian công bố').fill(day + 'T' + time);
    await expectNoHorizontalOverflow(page);
    await page.getByRole('button', { name: 'Lưu lịch' }).click();
    await expect(page.getByText(/Sẽ công bố/)).toContainText(time);
    await page.reload();
    await expect(page.getByText(/Sẽ công bố/)).toContainText(time);
  }
  await page.getByRole('button', { name: 'Đổi lịch' }).click();
  await page.getByRole('button', { name: 'Hủy lịch' }).click();
  await expect(page.getByText('Chưa hẹn giờ')).toBeVisible();
});
