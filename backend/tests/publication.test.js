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
  const res = await fixture.request(`/classes/${classId}/components`, {
    method: 'PUT',
    token,
    body: { version, components },
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function saveScores(fixture, classId, token, version, entries) {
  const res = await fixture.request(`/classes/${classId}/scores`, {
    method: 'PUT',
    token,
    body: { version, entries },
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function publish(fixture, classId, token, version) {
  return fixture.request(`/classes/${classId}/publications`, {
    method: 'POST',
    token,
    body: { version },
  });
}

test('Điều kiện công bố, không thấy nháp, công bố đồng thời và idempotent không nhân đôi thông báo', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const s1Auth = await fixture.login(fixture.student);
  const s2Auth = await fixture.login(studentTwo);

  const course = await fixture.createClass({ isOpen: true });
  const emptyClass = await fixture.createClass({ isOpen: true });
  const enrollOne = await enrollStudent(fixture, course.id, s1Auth.token);
  await enrollStudent(fixture, course.id, s2Auth.token);

  // Chưa có cấu hình thành phần (2 lượt đăng ký -> version 2) -> NO_COMPONENTS.
  const noCompRes = await publish(fixture, course.id, teacherAuth.token, 2);
  assert.equal(noCompRes.status, 409);
  assert.equal((await noCompRes.json()).code, 'NO_COMPONENTS');

  // Lớp có cấu hình nhưng không có sinh viên đang học -> EMPTY_CLASS.
  await setComponents(fixture, emptyClass.id, teacherAuth.token, 0, [
    { name: 'Tổng hợp', weight: 100 },
  ]);
  const emptyPubRes = await publish(fixture, emptyClass.id, teacherAuth.token, 1);
  assert.equal(emptyPubRes.status, 409);
  assert.equal((await emptyPubRes.json()).code, 'EMPTY_CLASS');

  // Cấu hình (v2->3) và nhập điểm nháp (v3->4): sinh viên 1 đủ điểm, sinh viên 2 thiếu điểm.
  const configured = await setComponents(fixture, course.id, teacherAuth.token, 2, [
    { name: 'Giữa kỳ', weight: 40 },
    { name: 'Cuối kỳ', weight: 60 },
  ]);
  const [compMid, compFinal] = configured.components;
  const drafted = await saveScores(fixture, course.id, teacherAuth.token, 3, [
    { enrollmentId: enrollOne, componentId: compMid.id, value: 7 },
    { enrollmentId: enrollOne, componentId: compFinal.id, value: 8.5 },
  ]);
  assert.equal(drafted.version, 4);
  assert.equal(drafted.publicationState, 'UNPUBLISHED');

  // Sinh viên chưa thấy điểm nháp và chưa có thông báo.
  const draftResultRes = await fixture.request(`/classes/${course.id}/results`, {
    token: s1Auth.token,
  });
  assert.equal(draftResultRes.status, 200);
  assert.deepEqual(await draftResultRes.json(), { publication: null });

  const draftNotifRes = await fixture.request('/notifications', { token: s1Auth.token });
  assert.equal(draftNotifRes.status, 200);
  assert.deepEqual(await draftNotifRes.json(), { unreadCount: 0, items: [] });

  // Sai version -> STALE_VERSION.
  const stalePubRes = await publish(fixture, course.id, teacherAuth.token, 3);
  assert.equal(stalePubRes.status, 409);
  assert.equal((await stalePubRes.json()).code, 'STALE_VERSION');

  // Công bố đồng thời cùng version 4: một 201 và một 200 trả cùng bản.
  const concurrent = await Promise.all([
    publish(fixture, course.id, teacherAuth.token, 4),
    publish(fixture, course.id, teacherAuth.token, 4),
  ]);
  const bodies = await Promise.all(
    concurrent.map(async (res) => ({ status: res.status, body: await res.json() })),
  );
  assert.deepEqual(
    bodies.map((item) => item.status).sort((a, b) => a - b),
    [200, 201],
  );
  assert.equal(bodies[0].body.id, bodies[1].body.id);
  assert.equal(bodies[0].body.version, 4);
  assert.equal(bodies[1].body.version, 4);
  assert.equal(bodies[0].body.publishedAt, bodies[1].body.publishedAt);
  assert.equal(bodies[0].body.recipientCount, 2);
  assert.equal(bodies[1].body.recipientCount, 2);

  // Gọi lặp tuần tự cùng version 4 -> 200 idempotent, giữ nguyên bản và không nhân đôi thông báo.
  const repeatRes = await publish(fixture, course.id, teacherAuth.token, 4);
  assert.equal(repeatRes.status, 200);
  const repeatBody = await repeatRes.json();
  assert.deepEqual(repeatBody, bodies[0].body);

  // Sinh viên 1 thấy đúng snapshot đầy đủ; sinh viên 2 thấy snapshot thiếu điểm.
  const resOne = await fixture.request(`/classes/${course.id}/results`, { token: s1Auth.token });
  assert.equal(resOne.status, 200);
  const pubOne = (await resOne.json()).publication;
  assert.equal(pubOne.version, 4);
  assert.equal(pubOne.publishedAt, repeatBody.publishedAt);
  assert.equal(pubOne.finalScore, 7.9);
  assert.equal(pubOne.passed, true);
  assert.deepEqual(pubOne.details, [
    { componentId: compMid.id, name: 'Giữa kỳ', weight: 40, value: 7 },
    { componentId: compFinal.id, name: 'Cuối kỳ', weight: 60, value: 8.5 },
  ]);

  const resTwo = await fixture.request(`/classes/${course.id}/results`, { token: s2Auth.token });
  assert.equal(resTwo.status, 200);
  const pubTwo = (await resTwo.json()).publication;
  assert.equal(pubTwo.version, 4);
  assert.equal(pubTwo.finalScore, null);
  assert.equal(pubTwo.passed, null);
  assert.deepEqual(pubTwo.details, [
    { componentId: compMid.id, name: 'Giữa kỳ', weight: 40, value: null },
    { componentId: compFinal.id, name: 'Cuối kỳ', weight: 60, value: null },
  ]);

  // Mỗi sinh viên chỉ nhận đúng 1 thông báo PUBLISHED, không rò điểm.
  for (const token of [s1Auth.token, s2Auth.token]) {
    const notifRes = await fixture.request('/notifications', { token });
    assert.equal(notifRes.status, 200);
    const notifBody = await notifRes.json();
    assert.equal(notifBody.unreadCount, 1);
    assert.equal(notifBody.items.length, 1);
    const item = notifBody.items[0];
    assert.deepEqual(Object.keys(item).sort(), [
      'canOpen',
      'classCode',
      'classId',
      'className',
      'createdAt',
      'id',
      'kind',
      'readAt',
      'version',
    ]);
    assert.equal(item.classId, course.id);
    assert.equal(item.classCode, course.code);
    assert.equal(item.version, 4);
    assert.equal(item.kind, 'PUBLISHED');
    assert.equal(item.readAt, null);
    assert.equal(item.canOpen, true);
  }
});

test('Sửa nháp sau công bố vẫn thấy bản cũ, công bố lại cập nhật snapshot và tạo REPUBLISHED', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);

  const course = await fixture.createClass({ isOpen: true });
  const enrollId = await enrollStudent(fixture, course.id, studentAuth.token);

  const configured = await setComponents(fixture, course.id, teacherAuth.token, 1, [
    { name: 'Chuyên cần', weight: 30 },
    { name: 'Thi', weight: 70 },
  ]);
  const [compA, compB] = configured.components;

  await saveScores(fixture, course.id, teacherAuth.token, 2, [
    { enrollmentId: enrollId, componentId: compA.id, value: 4 },
    { enrollmentId: enrollId, componentId: compB.id, value: 4 },
  ]);

  const firstPubRes = await publish(fixture, course.id, teacherAuth.token, 3);
  assert.equal(firstPubRes.status, 201);
  const firstPub = await firstPubRes.json();

  // Sửa tên thành phần (v3->4) và điểm nháp (v4->5) -> trạng thái bảng điểm thành CHANGED.
  await setComponents(fixture, course.id, teacherAuth.token, 3, [
    { id: compA.id, name: 'Quá trình mới', weight: 50 },
    { id: compB.id, name: 'Cuối kỳ mới', weight: 50 },
  ]);
  const edited = await saveScores(fixture, course.id, teacherAuth.token, 4, [
    { enrollmentId: enrollId, componentId: compA.id, value: 9 },
    { enrollmentId: enrollId, componentId: compB.id, value: 9 },
  ]);
  assert.equal(edited.version, 5);
  assert.equal(edited.publicationState, 'CHANGED');

  // Sinh viên vẫn chỉ thấy snapshot cũ v3 (độc lập cấu hình hiện tại và điểm nháp mới).
  const beforeRepubRes = await fixture.request(`/classes/${course.id}/results`, {
    token: studentAuth.token,
  });
  assert.equal(beforeRepubRes.status, 200);
  const beforeRepub = (await beforeRepubRes.json()).publication;
  assert.equal(beforeRepub.version, 3);
  assert.equal(beforeRepub.publishedAt, firstPub.publishedAt);
  assert.equal(beforeRepub.finalScore, 4);
  assert.equal(beforeRepub.passed, false);
  assert.deepEqual(beforeRepub.details, [
    { componentId: compA.id, name: 'Chuyên cần', weight: 30, value: 4 },
    { componentId: compB.id, name: 'Thi', weight: 70, value: 4 },
  ]);

  // Công bố lại phiên bản 5.
  const repubRes = await publish(fixture, course.id, teacherAuth.token, 5);
  assert.equal(repubRes.status, 201);
  const repub = await repubRes.json();
  assert.equal(repub.version, 5);
  assert.equal(repub.recipientCount, 1);

  const gradesAfterRepubRes = await fixture.request(`/classes/${course.id}/grades`, {
    token: teacherAuth.token,
  });
  assert.equal(gradesAfterRepubRes.status, 200);
  assert.equal((await gradesAfterRepubRes.json()).publicationState, 'PUBLISHED');

  const afterRepubRes = await fixture.request(`/classes/${course.id}/results`, {
    token: studentAuth.token,
  });
  assert.equal(afterRepubRes.status, 200);
  const afterRepub = (await afterRepubRes.json()).publication;
  assert.equal(afterRepub.version, 5);
  assert.equal(afterRepub.publishedAt, repub.publishedAt);
  assert.equal(afterRepub.finalScore, 9);
  assert.equal(afterRepub.passed, true);
  assert.deepEqual(afterRepub.details, [
    { componentId: compA.id, name: 'Quá trình mới', weight: 50, value: 9 },
    { componentId: compB.id, name: 'Cuối kỳ mới', weight: 50, value: 9 },
  ]);

  const notifRes = await fixture.request('/notifications', { token: studentAuth.token });
  assert.equal(notifRes.status, 200);
  const notifBody = await notifRes.json();
  assert.equal(notifBody.unreadCount, 2);
  assert.equal(notifBody.items.length, 2);
  assert.equal(notifBody.items[0].version, 5);
  assert.equal(notifBody.items[0].kind, 'REPUBLISHED');
  assert.equal(notifBody.items[1].version, 3);
  assert.equal(notifBody.items[1].kind, 'PUBLISHED');
});

test('Công bố lại sau khi rút lớp, bảo lưu bản công bố qua lần công bố vắng mặt và chặn lớp rỗng', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const s1Auth = await fixture.login(fixture.student);
  const s2Auth = await fixture.login(studentTwo);

  const course = await fixture.createClass({ isOpen: true });
  const enrollOne = await enrollStudent(fixture, course.id, s1Auth.token);
  const enrollTwo = await enrollStudent(fixture, course.id, s2Auth.token);

  const configured = await setComponents(fixture, course.id, teacherAuth.token, 2, [
    { name: 'Tổng hợp', weight: 100 },
  ]);
  const compId = configured.components[0].id;

  await saveScores(fixture, course.id, teacherAuth.token, 3, [
    { enrollmentId: enrollOne, componentId: compId, value: 6.5 },
    { enrollmentId: enrollTwo, componentId: compId, value: 7 },
  ]);

  // Lần công bố 1 (v4): cả hai sinh viên đều đang học.
  const pub1Res = await publish(fixture, course.id, teacherAuth.token, 4);
  assert.equal(pub1Res.status, 201);
  const pub1 = await pub1Res.json();
  assert.equal(pub1.recipientCount, 2);

  // Sinh viên 1 rút lớp: gradeVersion tăng từ 4 lên 5.
  await withdrawStudent(fixture, course.id, s1Auth.token);

  // Khi đang rút: không xem được /results và thông báo cũ có canOpen = false.
  const withdrawnResultRes = await fixture.request(`/classes/${course.id}/results`, {
    token: s1Auth.token,
  });
  assert.equal(withdrawnResultRes.status, 403);
  assert.equal((await withdrawnResultRes.json()).code, 'FORBIDDEN');

  const s1NotifWhileOutRes = await fixture.request('/notifications', { token: s1Auth.token });
  assert.equal(s1NotifWhileOutRes.status, 200);
  const s1NotifWhileOut = await s1NotifWhileOutRes.json();
  assert.equal(s1NotifWhileOut.items.length, 1);
  assert.equal(s1NotifWhileOut.items[0].canOpen, false);

  // Giảng viên sửa điểm cho sinh viên 2 (v5->6) và công bố lại sau khi sinh viên 1 đã rút (v6).
  await saveScores(fixture, course.id, teacherAuth.token, 5, [
    { enrollmentId: enrollTwo, componentId: compId, value: 9 },
  ]);
  const pub2Res = await publish(fixture, course.id, teacherAuth.token, 6);
  assert.equal(pub2Res.status, 201);
  const pub2 = await pub2Res.json();
  assert.equal(pub2.version, 6);
  assert.equal(pub2.recipientCount, 1);

  // Sinh viên 2 nhận bản mới v6 và thông báo REPUBLISHED.
  const s2ResultRes = await fixture.request(`/classes/${course.id}/results`, { token: s2Auth.token });
  assert.equal(s2ResultRes.status, 200);
  assert.equal((await s2ResultRes.json()).publication.finalScore, 9);

  const s2NotifRes = await fixture.request('/notifications', { token: s2Auth.token });
  assert.equal(s2NotifRes.status, 200);
  const s2Notif = await s2NotifRes.json();
  assert.equal(s2Notif.items.length, 2);
  assert.equal(s2Notif.items[0].version, 6);
  assert.equal(s2Notif.items[0].kind, 'REPUBLISHED');

  // Sinh viên 1 vắng mặt ở lần công bố v6 nên không nhận thông báo v6.
  const s1NotifAfterPub2Res = await fixture.request('/notifications', { token: s1Auth.token });
  assert.equal(s1NotifAfterPub2Res.status, 200);
  const s1NotifAfterPub2 = await s1NotifAfterPub2Res.json();
  assert.equal(s1NotifAfterPub2.items.length, 1);
  assert.equal(s1NotifAfterPub2.items[0].version, 4);
  assert.equal(s1NotifAfterPub2.items[0].canOpen, false);

  // Sinh viên 1 đăng ký lại (v6->7): kích hoạt đúng Enrollment cũ, phục hồi snapshot v4 và canOpen = true.
  const reEnrollId = await enrollStudent(fixture, course.id, s1Auth.token);
  assert.equal(reEnrollId, enrollOne);

  const s1RestoredRes = await fixture.request(`/classes/${course.id}/results`, { token: s1Auth.token });
  assert.equal(s1RestoredRes.status, 200);
  const s1Restored = (await s1RestoredRes.json()).publication;
  assert.equal(s1Restored.version, 4);
  assert.equal(s1Restored.publishedAt, pub1.publishedAt);
  assert.equal(s1Restored.finalScore, 6.5);
  assert.equal(s1Restored.passed, true);

  const s1NotifRestoredRes = await fixture.request('/notifications', { token: s1Auth.token });
  assert.equal(s1NotifRestoredRes.status, 200);
  const s1NotifRestored = await s1NotifRestoredRes.json();
  assert.equal(s1NotifRestored.items.length, 1);
  assert.equal(s1NotifRestored.items[0].canOpen, true);

  // Công bố lại sau khi sinh viên 1 quay lại (v7->8): cả hai đều nhận bản mới.
  await saveScores(fixture, course.id, teacherAuth.token, 7, [
    { enrollmentId: reEnrollId, componentId: compId, value: 8.2 },
  ]);
  const pub3Res = await publish(fixture, course.id, teacherAuth.token, 8);
  assert.equal(pub3Res.status, 201);
  assert.equal((await pub3Res.json()).recipientCount, 2);

  const s1LatestRes = await fixture.request(`/classes/${course.id}/results`, { token: s1Auth.token });
  assert.equal(s1LatestRes.status, 200);
  const s1Latest = (await s1LatestRes.json()).publication;
  assert.equal(s1Latest.version, 8);
  assert.equal(s1Latest.finalScore, 8.2);

  // Nếu tất cả sinh viên rút hết (v8->9->10) rồi thử công bố lại -> 409 EMPTY_CLASS.
  await withdrawStudent(fixture, course.id, s1Auth.token);
  await withdrawStudent(fixture, course.id, s2Auth.token);
  const emptyRepubRes = await publish(fixture, course.id, teacherAuth.token, 10);
  assert.equal(emptyRepubRes.status, 409);
  assert.equal((await emptyRepubRes.json()).code, 'EMPTY_CLASS');
});

test('Thông báo riêng tư, phân quyền đọc thông báo, read idempotent và quyền công bố/xem kết quả', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const outsiderStudent = await fixture.createUser('STUDENT');
  const otherTeacher = await fixture.createUser('TEACHER');
  const teacherAuth = await fixture.login(fixture.teacher);
  const otherTeacherAuth = await fixture.login(otherTeacher);
  const adminAuth = await fixture.login(fixture.admin);
  const s1Auth = await fixture.login(fixture.student);
  const s2Auth = await fixture.login(studentTwo);
  const outsiderAuth = await fixture.login(outsiderStudent);

  const course = await fixture.createClass({ isOpen: true });
  const enrollOne = await enrollStudent(fixture, course.id, s1Auth.token);
  const enrollTwo = await enrollStudent(fixture, course.id, s2Auth.token);

  const configured = await setComponents(fixture, course.id, teacherAuth.token, 2, [
    { name: 'Tổng kết', weight: 100 },
  ]);
  const compId = configured.components[0].id;
  await saveScores(fixture, course.id, teacherAuth.token, 3, [
    { enrollmentId: enrollOne, componentId: compId, value: 8 },
    { enrollmentId: enrollTwo, componentId: compId, value: 6 },
  ]);

  // Phân quyền công bố: giảng viên khác, sinh viên, admin đều bị 403.
  for (const token of [otherTeacherAuth.token, s1Auth.token, adminAuth.token]) {
    const forbiddenPub = await publish(fixture, course.id, token, 4);
    assert.equal(forbiddenPub.status, 403);
    assert.equal((await forbiddenPub.json()).code, 'FORBIDDEN');
  }

  const pubRes = await publish(fixture, course.id, teacherAuth.token, 4);
  assert.equal(pubRes.status, 201);

  // Phân quyền xem /results: sinh viên ngoài lớp, giảng viên, admin đều bị 403.
  for (const token of [outsiderAuth.token, teacherAuth.token, adminAuth.token]) {
    const forbiddenRes = await fixture.request(`/classes/${course.id}/results`, { token });
    assert.equal(forbiddenRes.status, 403);
    assert.equal((await forbiddenRes.json()).code, 'FORBIDDEN');
  }

  // Chưa đăng nhập truy cập thông báo -> 401.
  const unauthNotif = await fixture.request('/notifications');
  assert.equal(unauthNotif.status, 401);
  assert.equal((await unauthNotif.json()).code, 'UNAUTHENTICATED');

  // Giảng viên, admin, sinh viên ngoài lớp không thấy thông báo của sinh viên trong lớp.
  for (const token of [teacherAuth.token, adminAuth.token, outsiderAuth.token]) {
    const res = await fixture.request('/notifications', { token });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { unreadCount: 0, items: [] });
  }

  const s1NotifsRes = await fixture.request('/notifications', { token: s1Auth.token });
  assert.equal(s1NotifsRes.status, 200);
  const s1Notifs = await s1NotifsRes.json();
  assert.equal(s1Notifs.unreadCount, 1);
  assert.equal(s1Notifs.items.length, 1);
  const notifOneId = s1Notifs.items[0].id;

  const s2NotifsRes = await fixture.request('/notifications', { token: s2Auth.token });
  assert.equal(s2NotifsRes.status, 200);
  const s2Notifs = await s2NotifsRes.json();
  assert.equal(s2Notifs.unreadCount, 1);
  assert.equal(s2Notifs.items.length, 1);
  assert.notEqual(s2Notifs.items[0].id, notifOneId);

  // UUID sai định dạng -> 400 VALIDATION.
  const badIdRes = await fixture.request('/notifications/not-a-uuid/read', {
    method: 'PUT',
    token: s1Auth.token,
  });
  assert.equal(badIdRes.status, 400);
  assert.equal((await badIdRes.json()).code, 'VALIDATION');

  // Chưa đăng nhập đánh dấu đọc -> 401.
  const unauthReadRes = await fixture.request(`/notifications/${notifOneId}/read`, {
    method: 'PUT',
  });
  assert.equal(unauthReadRes.status, 401);
  assert.equal((await unauthReadRes.json()).code, 'UNAUTHENTICATED');

  // Người khác (sinh viên 2, giảng viên, admin) không được đánh dấu đọc thông báo của sinh viên 1 -> 404.
  for (const token of [s2Auth.token, teacherAuth.token, adminAuth.token]) {
    const otherReadRes = await fixture.request(`/notifications/${notifOneId}/read`, {
      method: 'PUT',
      token,
    });
    assert.equal(otherReadRes.status, 404);
    assert.equal((await otherReadRes.json()).code, 'NOT_FOUND');
  }

  // Thông báo của sinh viên 1 vẫn chưa đọc sau các nỗ lực trái phép.
  const stillUnreadRes = await fixture.request('/notifications', { token: s1Auth.token });
  assert.equal(stillUnreadRes.status, 200);
  const stillUnread = await stillUnreadRes.json();
  assert.equal(stillUnread.unreadCount, 1);
  assert.equal(stillUnread.items[0].readAt, null);

  // Chính chủ đánh dấu đã đọc -> trả { id, readAt }.
  const firstReadRes = await fixture.request(`/notifications/${notifOneId}/read`, {
    method: 'PUT',
    token: s1Auth.token,
  });
  assert.equal(firstReadRes.status, 200);
  const firstRead = await firstReadRes.json();
  assert.equal(firstRead.id, notifOneId);
  assert.equal(typeof firstRead.readAt, 'string');
  assert.ok(!Number.isNaN(Date.parse(firstRead.readAt)));

  // Đánh dấu đã đọc lần hai -> idempotent, giữ nguyên readAt lần đầu.
  const secondReadRes = await fixture.request(`/notifications/${notifOneId}/read`, {
    method: 'PUT',
    token: s1Auth.token,
  });
  assert.equal(secondReadRes.status, 200);
  const secondRead = await secondReadRes.json();
  assert.deepEqual(secondRead, firstRead);

  const afterReadRes = await fixture.request('/notifications', { token: s1Auth.token });
  assert.equal(afterReadRes.status, 200);
  const afterRead = await afterReadRes.json();
  assert.equal(afterRead.unreadCount, 0);
  assert.equal(afterRead.items[0].readAt, firstRead.readAt);

  // Thông báo của sinh viên 2 vẫn chưa đọc (độc lập).
  const s2StillUnreadRes = await fixture.request('/notifications', { token: s2Auth.token });
  assert.equal(s2StillUnreadRes.status, 200);
  assert.equal((await s2StillUnreadRes.json()).unreadCount, 1);
});
test('Lên lịch công bố, thay lịch, huỷ, từ chối quá khứ 400 và sinh viên 403, đổi điểm xoá lịch, chạy due đồng thời chỉ một thông báo', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);
  const s1Auth = await fixture.login(fixture.student);
  const studentTwo = await fixture.createUser('STUDENT');
  const s2Auth = await fixture.login(studentTwo);

  const course = await fixture.createClass({ isOpen: true });
  const enrollOne = await enrollStudent(fixture, course.id, s1Auth.token);
  await enrollStudent(fixture, course.id, s2Auth.token);

  const configured = await setComponents(fixture, course.id, teacherAuth.token, 2, [
    { name: 'Giữa kỳ', weight: 40 },
    { name: 'Cuối kỳ', weight: 60 },
  ]);
  const [compMid, compFinal] = configured.components;
  await saveScores(fixture, course.id, teacherAuth.token, 3, [
    { enrollmentId: enrollOne, componentId: compMid.id, value: 7 },
    { enrollmentId: enrollOne, componentId: compFinal.id, value: 8.5 },
  ]);

  const scheduleFuture = new Date(Date.now() + 3600000).toISOString();

  // Sinh viên không được lên lịch -> 403.
  const forbidden = await fixture.request(`/classes/${course.id}/publication-schedule`, {
    method: 'PUT',
    token: s1Auth.token,
    body: { version: 4, scheduledAt: scheduleFuture },
  });
  assert.equal(forbidden.status, 403);

  // Quá khứ -> 400.
  const past = await fixture.request(`/classes/${course.id}/publication-schedule`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { version: 4, scheduledAt: new Date(Date.now() - 60000).toISOString() },
  });
  assert.equal(past.status, 400);

  // Lên lịch.
  const scheduled = await fixture.request(`/classes/${course.id}/publication-schedule`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { version: 4, scheduledAt: scheduleFuture },
  });
  assert.equal(scheduled.status, 200);
  assert.equal((await scheduled.json()).scheduledAt, scheduleFuture);

  // Thay lịch.
  const scheduleLater = new Date(Date.now() + 7200000).toISOString();
  const replaced = await fixture.request(`/classes/${course.id}/publication-schedule`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { version: 4, scheduledAt: scheduleLater },
  });
  assert.equal(replaced.status, 200);
  assert.equal((await replaced.json()).scheduledAt, scheduleLater);

  // Huỷ lịch.
  const cancelled = await fixture.request(`/classes/${course.id}/publication-schedule`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { version: 4, scheduledAt: null },
  });
  assert.equal(cancelled.status, 200);
  assert.equal((await cancelled.json()).scheduledAt, null);

  // Lên lịch lại rồi đổi điểm -> trigger xoá scheduledAt.
  await fixture.request(`/classes/${course.id}/publication-schedule`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { version: 4, scheduledAt: scheduleFuture },
  });
  await saveScores(fixture, course.id, teacherAuth.token, 4, [
    { enrollmentId: enrollOne, componentId: compMid.id, value: 9 },
  ]);
  const afterGrade = await fixture.prisma.courseClass.findUnique({
    where: { id: course.id },
  });
  assert.equal(afterGrade.scheduledAt, null);

  // Lên lịch lại và ép đã đến hạn.
  await fixture.request(`/classes/${course.id}/publication-schedule`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { version: 5, scheduledAt: scheduleFuture },
  });
  await fixture.prisma.courseClass.update({
    where: { id: course.id },
    data: { scheduledAt: new Date(Date.now() - 60000) },
  });

  const runDue = require('../src/services/publications').runDue;
  await Promise.all([runDue(), runDue()]);

  const publications = await fixture.prisma.publication.findMany({
    where: { classId: course.id },
  });
  assert.equal(publications.length, 1);

  const refreshed = await fixture.prisma.courseClass.findUnique({
    where: { id: course.id },
  });
  assert.equal(refreshed.scheduledAt, null);

  const notifications = await fixture.prisma.notification.findMany({
    where: { userId: fixture.student.id },
  });
  assert.equal(notifications.length, 1);
});
