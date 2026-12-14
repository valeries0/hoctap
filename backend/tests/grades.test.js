const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

async function enrollStudent(fixture, classId, token) {
  const res = await fixture.request(`/classes/${classId}/enrollment`, {
    method: 'POST',
    token,
  });
  assert.equal(res.status, 201);
  return (await res.json()).enrollmentId;
}

async function withdrawStudent(fixture, classId, token) {
  const res = await fixture.request(`/classes/${classId}/enrollment`, {
    method: 'DELETE',
    token,
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function setComponents(fixture, classId, token, version, components) {
  return fixture.request(`/classes/${classId}/components`, {
    method: 'PUT',
    token,
    body: { version, components },
  });
}

async function saveScores(fixture, classId, token, version, entries) {
  return fixture.request(`/classes/${classId}/scores`, {
    method: 'PUT',
    token,
    body: { version, entries },
  });
}

async function getGrades(fixture, classId, token) {
  const res = await fixture.request(`/classes/${classId}/grades`, { token });
  assert.equal(res.status, 200);
  return res.json();
}

function findRow(gradebook, enrollmentId) {
  const row = gradebook.rows.find((item) => item.enrollmentId === enrollmentId);
  assert.ok(row, `Không tìm thấy dòng điểm cho enrollment ${enrollmentId}`);
  return row;
}

test('Cấu hình trọng số 99.99/100/100.01, giữ điểm khi sửa và chặn COMPONENT_IN_USE kể cả điểm bảo lưu', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentOneAuth = await fixture.login(fixture.student);
  const studentTwoAuth = await fixture.login(studentTwo);

  const course = await fixture.createClass({ isOpen: true });
  const otherCourse = await fixture.createClass({ isOpen: true });
  const enrollOne = await enrollStudent(fixture, course.id, studentOneAuth.token);
  const enrollTwo = await enrollStudent(fixture, course.id, studentTwoAuth.token);

  // Mỗi lượt đăng ký/rút lớp tăng gradeVersion thêm 1 (2 sinh viên -> version 2).
  const initial = await getGrades(fixture, course.id, teacherAuth.token);
  assert.equal(initial.version, 2);
  assert.equal(initial.publicationState, 'UNPUBLISHED');
  assert.equal(initial.publishedAt, null);
  assert.deepEqual(initial.components, []);
  assert.equal(initial.rows.length, 2);
  for (const row of initial.rows) {
    assert.deepEqual(row.details, []);
    assert.equal(row.finalScore, null);
    assert.equal(row.passed, null);
  }

  const underWeightRes = await setComponents(fixture, course.id, teacherAuth.token, 2, [
    { name: 'Giữa kỳ', weight: 49.99 },
    { name: 'Cuối kỳ', weight: 50 },
  ]);
  assert.equal(underWeightRes.status, 400);
  assert.equal((await underWeightRes.json()).code, 'WEIGHT_TOTAL');

  const overWeightRes = await setComponents(fixture, course.id, teacherAuth.token, 2, [
    { name: 'Giữa kỳ', weight: 50.01 },
    { name: 'Cuối kỳ', weight: 50 },
  ]);
  assert.equal(overWeightRes.status, 400);
  assert.equal((await overWeightRes.json()).code, 'WEIGHT_TOTAL');

  const invalidPayloads = [
    [{ name: 'A', weight: 0 }, { name: 'B', weight: 100 }],
    [{ name: 'A', weight: -10 }, { name: 'B', weight: 110 }],
    [{ name: 'A', weight: 33.333 }, { name: 'B', weight: 66.667 }],
    [{ name: 'A', weight: '50' }, { name: 'B', weight: 50 }],
    [{ name: 'Chuyên cần', weight: 50 }, { name: '  chuyên cần  ', weight: 50 }],
    [],
  ];
  for (const components of invalidPayloads) {
    const res = await setComponents(fixture, course.id, teacherAuth.token, 2, components);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).code, 'VALIDATION');
  }

  const otherCompRes = await setComponents(fixture, otherCourse.id, teacherAuth.token, 0, [
    { name: 'Khác lớp', weight: 100 },
  ]);
  assert.equal(otherCompRes.status, 200);
  const otherCompId = (await otherCompRes.json()).components[0].id;

  const foreignCompRes = await setComponents(fixture, course.id, teacherAuth.token, 2, [
    { id: otherCompId, name: 'Mượn ID', weight: 100 },
  ]);
  assert.equal(foreignCompRes.status, 400);
  assert.equal((await foreignCompRes.json()).code, 'VALIDATION');

  const exactWeightRes = await setComponents(fixture, course.id, teacherAuth.token, 2, [
    { name: 'Chuyên cần', weight: 33.33 },
    { name: 'Giữa kỳ', weight: 33.33 },
    { name: 'Cuối kỳ', weight: 33.34 },
  ]);
  assert.equal(exactWeightRes.status, 200);
  const afterConfig = await exactWeightRes.json();
  assert.equal(afterConfig.version, 3);
  assert.equal(afterConfig.components.length, 3);
  assert.deepEqual(
    afterConfig.components.map((item) => ({ name: item.name, weight: item.weight, position: item.position })),
    [
      { name: 'Chuyên cần', weight: 33.33, position: 0 },
      { name: 'Giữa kỳ', weight: 33.33, position: 1 },
      { name: 'Cuối kỳ', weight: 33.34, position: 2 },
    ],
  );

  const [compAttendance, compMidterm, compFinal] = afterConfig.components;

  const dupIdRes = await setComponents(fixture, course.id, teacherAuth.token, 3, [
    { id: compAttendance.id, name: 'A', weight: 50 },
    { id: compAttendance.id.toUpperCase(), name: 'B', weight: 50 },
  ]);
  assert.equal(dupIdRes.status, 400);
  assert.equal((await dupIdRes.json()).code, 'VALIDATION');

  // Lưu điểm cho compMidterm ở sinh viên 1 và compFinal ở sinh viên 2, để compAttendance trống.
  const saveScoreRes = await saveScores(fixture, course.id, teacherAuth.token, 3, [
    { enrollmentId: enrollOne, componentId: compMidterm.id, value: 8 },
    { enrollmentId: enrollTwo, componentId: compFinal.id, value: 7.5 },
  ]);
  assert.equal(saveScoreRes.status, 200);
  const afterScore = await saveScoreRes.json();
  assert.equal(afterScore.version, 4);

  // Xóa thành phần chưa có điểm (compAttendance), đổi tên và trọng số các thành phần còn lại.
  const removeUnusedRes = await setComponents(fixture, course.id, teacherAuth.token, 4, [
    { id: compMidterm.id, name: 'Kiểm tra giữa kỳ', weight: 40 },
    { id: compFinal.id, name: 'Thi cuối kỳ', weight: 60 },
  ]);
  assert.equal(removeUnusedRes.status, 200);
  const afterRemoveUnused = await removeUnusedRes.json();
  assert.equal(afterRemoveUnused.version, 5);
  assert.deepEqual(
    afterRemoveUnused.components.map((item) => ({ id: item.id, name: item.name, weight: item.weight, position: item.position })),
    [
      { id: compMidterm.id, name: 'Kiểm tra giữa kỳ', weight: 40, position: 0 },
      { id: compFinal.id, name: 'Thi cuối kỳ', weight: 60, position: 1 },
    ],
  );
  const rowOneAfterEdit = findRow(afterRemoveUnused, enrollOne);
  assert.equal(rowOneAfterEdit.details[0].value, 8);
  assert.equal(rowOneAfterEdit.details[1].value, null);

  // Không cho xóa thành phần đang có điểm của sinh viên đang học.
  const removeUsedActiveRes = await setComponents(fixture, course.id, teacherAuth.token, 5, [
    { id: compFinal.id, name: 'Thi cuối kỳ', weight: 100 },
  ]);
  assert.equal(removeUsedActiveRes.status, 409);
  assert.equal((await removeUsedActiveRes.json()).code, 'COMPONENT_IN_USE');

  // Sinh viên 2 rút lớp: gradeVersion tăng từ 5 lên 6, điểm của compFinal chỉ còn ở hồ sơ bảo lưu.
  await withdrawStudent(fixture, course.id, studentTwoAuth.token);
  const afterWithdraw = await getGrades(fixture, course.id, teacherAuth.token);
  assert.equal(afterWithdraw.version, 6);
  assert.equal(afterWithdraw.rows.length, 1);
  assert.equal(afterWithdraw.rows[0].enrollmentId, enrollOne);
  assert.equal(afterWithdraw.rows[0].details[1].value, null);

  // Vẫn phải chặn xóa compFinal với COMPONENT_IN_USE vì còn điểm bảo lưu.
  const removeUsedWithdrawnRes = await setComponents(fixture, course.id, teacherAuth.token, 6, [
    { id: compMidterm.id, name: 'Kiểm tra giữa kỳ', weight: 100 },
  ]);
  assert.equal(removeUsedWithdrawnRes.status, 409);
  assert.equal((await removeUsedWithdrawnRes.json()).code, 'COMPONENT_IN_USE');

  const stillIntact = await getGrades(fixture, course.id, teacherAuth.token);
  assert.equal(stillIntact.version, 6);
  assert.equal(stillIntact.components.length, 2);
});

test('Nhập điểm 0, 10, null xóa điểm, điểm âm, ngoài miền, 4.95 làm tròn đạt và thiếu điểm', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const studentThree = await fixture.createUser('STUDENT');
  const studentFour = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const s1Auth = await fixture.login(fixture.student);
  const s2Auth = await fixture.login(studentTwo);
  const s3Auth = await fixture.login(studentThree);
  const s4Auth = await fixture.login(studentFour);

  const course = await fixture.createClass({ isOpen: true });
  const enrollOne = await enrollStudent(fixture, course.id, s1Auth.token);
  const enrollTwo = await enrollStudent(fixture, course.id, s2Auth.token);
  const enrollThree = await enrollStudent(fixture, course.id, s3Auth.token);
  const enrollFour = await enrollStudent(fixture, course.id, s4Auth.token);

  const configRes = await setComponents(fixture, course.id, teacherAuth.token, 4, [
    { name: 'Quá trình', weight: 50 },
    { name: 'Cuối kỳ', weight: 50 },
  ]);
  assert.equal(configRes.status, 200);
  const config = await configRes.json();
  assert.equal(config.version, 5);
  const [compProcess, compFinal] = config.components;

  // Kiểm tra các giá trị ngoài miền: điểm âm, > 10, quá 2 chữ số thập phân, chuỗi.
  const invalidValues = [-0.01, -1, 10.01, 11, 7.125, '8'];
  for (const value of invalidValues) {
    const res = await saveScores(fixture, course.id, teacherAuth.token, 5, [
      { enrollmentId: enrollOne, componentId: compProcess.id, value },
    ]);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).code, 'VALIDATION');
  }

  // Trùng cặp (enrollmentId, componentId) trong cùng lô.
  const dupPairRes = await saveScores(fixture, course.id, teacherAuth.token, 5, [
    { enrollmentId: enrollOne, componentId: compProcess.id, value: 5 },
    { enrollmentId: enrollOne.toUpperCase(), componentId: compProcess.id, value: 6 },
  ]);
  assert.equal(dupPairRes.status, 400);
  assert.equal((await dupPairRes.json()).code, 'VALIDATION');

  // Nhập các mốc: 0/0 (không phải trống), 10/10, 4.9/5.0 (= 4.95 -> 5.0 đạt), 4.88/5.0 (= 4.94 -> 4.9 không đạt).
  const saveRes = await saveScores(fixture, course.id, teacherAuth.token, 5, [
    { enrollmentId: enrollOne, componentId: compProcess.id, value: 0 },
    { enrollmentId: enrollOne, componentId: compFinal.id, value: 0 },
    { enrollmentId: enrollTwo, componentId: compProcess.id, value: 10 },
    { enrollmentId: enrollTwo, componentId: compFinal.id, value: 10 },
    { enrollmentId: enrollThree, componentId: compProcess.id, value: 4.9 },
    { enrollmentId: enrollThree, componentId: compFinal.id, value: 5 },
    { enrollmentId: enrollFour, componentId: compProcess.id, value: 4.88 },
    { enrollmentId: enrollFour, componentId: compFinal.id, value: 5 },
  ]);
  assert.equal(saveRes.status, 200);
  const afterSave = await saveRes.json();
  assert.equal(afterSave.version, 6);

  const rowZero = findRow(afterSave, enrollOne);
  assert.equal(rowZero.details[0].value, 0);
  assert.equal(rowZero.details[1].value, 0);
  assert.equal(rowZero.finalScore, 0);
  assert.equal(rowZero.passed, false);

  const rowTen = findRow(afterSave, enrollTwo);
  assert.equal(rowTen.details[0].value, 10);
  assert.equal(rowTen.details[1].value, 10);
  assert.equal(rowTen.finalScore, 10);
  assert.equal(rowTen.passed, true);

  const rowRoundPass = findRow(afterSave, enrollThree);
  assert.equal(rowRoundPass.finalScore, 5);
  assert.equal(rowRoundPass.passed, true);

  const rowRoundFail = findRow(afterSave, enrollFour);
  assert.equal(rowRoundFail.finalScore, 4.9);
  assert.equal(rowRoundFail.passed, false);

  // Gửi null để xóa điểm: ô trở thành null, thiếu điểm nên finalScore và passed trở thành null.
  const clearRes = await saveScores(fixture, course.id, teacherAuth.token, 6, [
    { enrollmentId: enrollTwo, componentId: compFinal.id, value: null },
  ]);
  assert.equal(clearRes.status, 200);
  const afterClear = await clearRes.json();
  assert.equal(afterClear.version, 7);

  const rowMissing = findRow(afterClear, enrollTwo);
  assert.equal(rowMissing.details[0].value, 10);
  assert.equal(rowMissing.details[1].value, null);
  assert.equal(rowMissing.finalScore, null);
  assert.equal(rowMissing.passed, null);

  // Số 0 ở sinh viên 1 vẫn khác ô trống.
  const rowZeroAgain = findRow(afterClear, enrollOne);
  assert.equal(rowZeroAgain.details[0].value, 0);
  assert.equal(rowZeroAgain.finalScore, 0);
  assert.equal(rowZeroAgain.passed, false);
});

test('Chặn version stale tuần tự/đồng thời và rollback nguyên tử khi lô điểm có lỗi', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const studentOther = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const s1Auth = await fixture.login(fixture.student);
  const s2Auth = await fixture.login(studentTwo);
  const sOtherAuth = await fixture.login(studentOther);

  const classA = await fixture.createClass({
    isOpen: true,
    slots: [{ weekday: 1, start: '08:00', end: '09:30' }],
  });
  const classB = await fixture.createClass({
    isOpen: true,
    slots: [{ weekday: 2, start: '10:00', end: '11:30' }],
  });

  const enrollA1 = await enrollStudent(fixture, classA.id, s1Auth.token);
  const enrollA2 = await enrollStudent(fixture, classA.id, s2Auth.token);
  const enrollB = await enrollStudent(fixture, classB.id, sOtherAuth.token);

  const compARes = await setComponents(fixture, classA.id, teacherAuth.token, 2, [
    { name: 'Tổng hợp', weight: 100 },
  ]);
  assert.equal(compARes.status, 200);
  const compA = (await compARes.json()).components[0];

  const compBRes = await setComponents(fixture, classB.id, teacherAuth.token, 1, [
    { name: 'Tổng hợp B', weight: 100 },
  ]);
  assert.equal(compBRes.status, 200);
  const compB = (await compBRes.json()).components[0];

  // Stale version khi cấu hình lại thành phần (classA hiện ở version 3).
  const staleCompRes = await setComponents(fixture, classA.id, teacherAuth.token, 2, [
    { id: compA.id, name: 'Đổi tên cũ', weight: 100 },
  ]);
  assert.equal(staleCompRes.status, 409);
  assert.equal((await staleCompRes.json()).code, 'STALE_VERSION');

  const initScoreRes = await saveScores(fixture, classA.id, teacherAuth.token, 3, [
    { enrollmentId: enrollA1, componentId: compA.id, value: 6.5 },
  ]);
  assert.equal(initScoreRes.status, 200);
  assert.equal((await initScoreRes.json()).version, 4);

  // Stale version tuần tự khi lưu điểm.
  const staleScoreRes = await saveScores(fixture, classA.id, teacherAuth.token, 3, [
    { enrollmentId: enrollA1, componentId: compA.id, value: 9 },
  ]);
  assert.equal(staleScoreRes.status, 409);
  assert.equal((await staleScoreRes.json()).code, 'STALE_VERSION');

  // Rollback lô lỗi: 1 ô hợp lệ + 1 enrollment thuộc lớp khác.
  const badEnrollRes = await saveScores(fixture, classA.id, teacherAuth.token, 4, [
    { enrollmentId: enrollA1, componentId: compA.id, value: 9.5 },
    { enrollmentId: enrollB, componentId: compA.id, value: 8 },
  ]);
  assert.equal(badEnrollRes.status, 409);
  assert.equal((await badEnrollRes.json()).code, 'INVALID_ENROLLMENT');

  // Rollback lô lỗi: 1 ô hợp lệ + 1 component thuộc lớp khác.
  const badCompRes = await saveScores(fixture, classA.id, teacherAuth.token, 4, [
    { enrollmentId: enrollA1, componentId: compA.id, value: 9.5 },
    { enrollmentId: enrollA2, componentId: compB.id, value: 8 },
  ]);
  assert.equal(badCompRes.status, 409);
  assert.equal((await badCompRes.json()).code, 'INVALID_COMPONENT');

  // Rollback lô lỗi: 1 ô hợp lệ + 1 giá trị điểm âm.
  const badValueRes = await saveScores(fixture, classA.id, teacherAuth.token, 4, [
    { enrollmentId: enrollA1, componentId: compA.id, value: 9.5 },
    { enrollmentId: enrollA2, componentId: compA.id, value: -0.5 },
  ]);
  assert.equal(badValueRes.status, 400);
  assert.equal((await badValueRes.json()).code, 'VALIDATION');

  // Sinh viên 2 rút lớp (version 4 -> 5): lô chứa sinh viên đã rút phải rollback hoàn toàn.
  await withdrawStudent(fixture, classA.id, s2Auth.token);
  const withdrawnEnrollRes = await saveScores(fixture, classA.id, teacherAuth.token, 5, [
    { enrollmentId: enrollA1, componentId: compA.id, value: 9.5 },
    { enrollmentId: enrollA2, componentId: compA.id, value: 7 },
  ]);
  assert.equal(withdrawnEnrollRes.status, 409);
  assert.equal((await withdrawnEnrollRes.json()).code, 'INVALID_ENROLLMENT');

  const afterRollbacks = await getGrades(fixture, classA.id, teacherAuth.token);
  assert.equal(afterRollbacks.version, 5);
  assert.equal(findRow(afterRollbacks, enrollA1).details[0].value, 6.5);

  // Hai yêu cầu lưu điểm đồng thời cùng version 5: chỉ một thành công, một nhận 409 STALE_VERSION.
  const concurrent = await Promise.all(
    [7, 8.5].map(async (value) => {
      const res = await saveScores(fixture, classA.id, teacherAuth.token, 5, [
        { enrollmentId: enrollA1, componentId: compA.id, value },
      ]);
      return { value, status: res.status, body: await res.json() };
    }),
  );
  const winners = concurrent.filter((item) => item.status === 200);
  const losers = concurrent.filter((item) => item.status === 409);
  assert.equal(winners.length, 1);
  assert.equal(losers.length, 1);
  assert.equal(winners[0].body.version, 6);
  assert.equal(losers[0].body.code, 'STALE_VERSION');

  const finalState = await getGrades(fixture, classA.id, teacherAuth.token);
  assert.equal(finalState.version, 6);
  assert.equal(findRow(finalState, enrollA1).details[0].value, winners[0].value);
});

test('Kiểm tra phân quyền bảng điểm cho khách, sinh viên, quản trị viên và giảng viên khác', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const otherTeacher = await fixture.createUser('TEACHER');
  const teacherAuth = await fixture.login(fixture.teacher);
  const otherTeacherAuth = await fixture.login(otherTeacher);
  const studentAuth = await fixture.login(fixture.student);
  const adminAuth = await fixture.login(fixture.admin);

  const course = await fixture.createClass({ isOpen: true });
  const enrollId = await enrollStudent(fixture, course.id, studentAuth.token);
  const compRes = await setComponents(fixture, course.id, teacherAuth.token, 1, [
    { name: 'Cuối kỳ', weight: 100 },
  ]);
  assert.equal(compRes.status, 200);
  const compId = (await compRes.json()).components[0].id;

  const unauthRes = await fixture.request(`/classes/${course.id}/grades`);
  assert.equal(unauthRes.status, 401);
  assert.equal((await unauthRes.json()).code, 'UNAUTHENTICATED');

  for (const token of [otherTeacherAuth.token, studentAuth.token, adminAuth.token]) {
    const getRes = await fixture.request(`/classes/${course.id}/grades`, { token });
    assert.equal(getRes.status, 403);
    assert.equal((await getRes.json()).code, 'FORBIDDEN');

    const putCompRes = await setComponents(fixture, course.id, token, 2, [
      { id: compId, name: 'Sửa trái phép', weight: 100 },
    ]);
    assert.equal(putCompRes.status, 403);
    assert.equal((await putCompRes.json()).code, 'FORBIDDEN');

    const putScoreRes = await saveScores(fixture, course.id, token, 2, [
      { enrollmentId: enrollId, componentId: compId, value: 9 },
    ]);
    assert.equal(putScoreRes.status, 403);
    assert.equal((await putScoreRes.json()).code, 'FORBIDDEN');
  }
});
