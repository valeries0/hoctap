const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { Ctx } = require('./helpers');

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readZip(buffer) {
  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length >= 22, 'Tệp ZIP quá ngắn.');

  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.notEqual(eocdOffset, -1, 'Không tìm thấy EOCD trong tệp ZIP.');

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  assert.ok(cdOffset + cdSize <= eocdOffset, 'Central directory vượt quá EOCD.');

  const entries = new Map();
  let cursor = cdOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    assert.equal(buffer.readUInt32LE(cursor), 0x02014b50, 'Sai chữ ký central directory.');
    const method = buffer.readUInt16LE(cursor + 10);
    const expectedCrc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');

    assert.equal(buffer.readUInt32LE(localOffset), 0x04034b50, 'Sai chữ ký local header.');
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const rawData = buffer.subarray(dataStart, dataStart + compressedSize);

    let content;
    if (method === 0) content = rawData;
    else if (method === 8) content = zlib.inflateRawSync(rawData);
    else assert.fail(`Phương thức nén ZIP không hỗ trợ: ${method}`);

    assert.equal(content.length, uncompressedSize, `Sai kích thước giải nén của ${name}.`);
    assert.equal(crc32(content), expectedCrc, `Sai CRC32 của ${name}.`);
    entries.set(name, content.toString('utf8'));
    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function extractRows(sheetXml) {
  const rows = [];
  const regex = /<row r="(\d+)">([\s\S]*?)<\/row>/g;
  let match = regex.exec(sheetXml);
  while (match) {
    rows.push({ number: Number(match[1]), xml: match[2] });
    match = regex.exec(sheetXml);
  }
  return rows;
}

async function enrollStudent(fixture, classId, token) {
  const res = await fixture.request(`/classes/${classId}/enrollment`, {
    method: 'POST',
    token,
  });
  assert.equal(res.status, 201);
  return (await res.json()).enrollmentId;
}

async function readGradebook(fixture, classId, token) {
  const res = await fixture.request(`/classes/${classId}/grades`, { token });
  assert.equal(res.status, 200);
  return res.json();
}

async function setComponents(fixture, classId, token, components) {
  const current = await readGradebook(fixture, classId, token);
  const res = await fixture.request(`/classes/${classId}/components`, {
    method: 'PUT',
    token,
    body: { version: current.version, components },
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function saveScores(fixture, classId, token, entries) {
  const current = await readGradebook(fixture, classId, token);
  const res = await fixture.request(`/classes/${classId}/scores`, {
    method: 'PUT',
    token,
    body: { version: current.version, entries },
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function publishGrades(fixture, classId, token) {
  const current = await readGradebook(fixture, classId, token);
  const res = await fixture.request(`/classes/${classId}/publications`, {
    method: 'POST',
    token,
    body: { version: current.version },
  });
  assert.equal(res.status, 201);
  return res.json();
}

test('Thống kê lớp khi rỗng hoặc chưa có tổng kết trả null không chia cho 0', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentOneAuth = await fixture.login(fixture.student);
  const studentTwoAuth = await fixture.login(studentTwo);

  const course = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
  });

  const emptyRes = await fixture.request(`/classes/${course.id}/stats`, {
    token: teacherAuth.token,
  });
  assert.equal(emptyRes.status, 200);
  const emptyBody = await emptyRes.json();
  assert.deepEqual(emptyBody, {
    stats: {
      enrolledCount: 0,
      missingCount: 0,
      completedCount: 0,
      passedCount: 0,
      failedCount: 0,
      average: null,
      passRate: null,
      histogram: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      attendance: { present: 0, absent: 0, excused: 0 },
    },
    rows: [],
  });

  const enrollOne = await enrollStudent(fixture, course.id, studentOneAuth.token);
  await enrollStudent(fixture, course.id, studentTwoAuth.token);

  const gradebook = await setComponents(fixture, course.id, teacherAuth.token, [
    { name: 'Giữa kỳ', weight: 40 },
    { name: 'Cuối kỳ', weight: 60 },
  ]);
  await saveScores(fixture, course.id, teacherAuth.token, [
    { enrollmentId: enrollOne, componentId: gradebook.components[0].id, value: 8 },
  ]);

  const partialRes = await fixture.request(`/classes/${course.id}/stats`, {
    token: teacherAuth.token,
  });
  assert.equal(partialRes.status, 200);
  const partialBody = await partialRes.json();
  assert.deepEqual(partialBody.stats, {
    enrolledCount: 2,
    missingCount: 2,
    completedCount: 0,
    passedCount: 0,
    failedCount: 0,
    average: null,
    passRate: null,
    histogram: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    attendance: { present: 0, absent: 0, excused: 0 },
  });
  assert.equal(partialBody.rows.length, 2);
  assert.equal(partialBody.rows.every((row) => row.finalScore === null && row.passed === null), true);
});

test('Thống kê dùng đúng mẫu số đủ điểm, histogram 11 nhóm, chỉ tính active và điểm nháp mới nhất', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const studentThree = await fixture.createUser('STUDENT');
  const studentFour = await fixture.createUser('STUDENT');
  const studentWithdrawn = await fixture.createUser('STUDENT');

  const teacherAuth = await fixture.login(fixture.teacher);
  const s1Auth = await fixture.login(fixture.student);
  const s2Auth = await fixture.login(studentTwo);
  const s3Auth = await fixture.login(studentThree);
  const s4Auth = await fixture.login(studentFour);
  const s5Auth = await fixture.login(studentWithdrawn);

  const course = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
  });

  const e1 = await enrollStudent(fixture, course.id, s1Auth.token);
  const e2 = await enrollStudent(fixture, course.id, s2Auth.token);
  const e3 = await enrollStudent(fixture, course.id, s3Auth.token);
  const e4 = await enrollStudent(fixture, course.id, s4Auth.token);
  const e5 = await enrollStudent(fixture, course.id, s5Auth.token);

  const gb = await setComponents(fixture, course.id, teacherAuth.token, [
    { name: 'Giữa kỳ', weight: 40 },
    { name: 'Cuối kỳ', weight: 60 },
  ]);
  const [midterm, finalExam] = gb.components;

  await saveScores(fixture, course.id, teacherAuth.token, [
    { enrollmentId: e1, componentId: midterm.id, value: 0 },
    { enrollmentId: e1, componentId: finalExam.id, value: 0 },
    { enrollmentId: e2, componentId: midterm.id, value: 4.95 },
    { enrollmentId: e2, componentId: finalExam.id, value: 4.95 },
    { enrollmentId: e3, componentId: midterm.id, value: 10 },
    { enrollmentId: e3, componentId: finalExam.id, value: 10 },
    { enrollmentId: e4, componentId: midterm.id, value: 7.5 },
    { enrollmentId: e5, componentId: midterm.id, value: 9 },
    { enrollmentId: e5, componentId: finalExam.id, value: 9 },
  ]);

  const sessionRes = await fixture.request(`/classes/${course.id}/sessions`, {
    method: 'POST',
    token: teacherAuth.token,
    body: { date: '2026-09-07' },
  });
  assert.equal(sessionRes.status, 201);
  const session = await sessionRes.json();

  const attRes = await fixture.request(
    `/classes/${course.id}/sessions/${session.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 0,
        entries: [
          { enrollmentId: e1, status: 'PRESENT' },
          { enrollmentId: e2, status: 'ABSENT' },
          { enrollmentId: e3, status: 'EXCUSED' },
          { enrollmentId: e5, status: 'ABSENT' },
        ],
      },
    },
  );
  assert.equal(attRes.status, 200);

  const withdrawRes = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'DELETE',
    token: s5Auth.token,
  });
  assert.equal(withdrawRes.status, 200);

  const statsRes = await fixture.request(`/classes/${course.id}/stats`, {
    token: teacherAuth.token,
  });
  assert.equal(statsRes.status, 200);
  const body = await statsRes.json();
  assert.deepEqual(body.stats, {
    enrolledCount: 4,
    missingCount: 1,
    completedCount: 3,
    passedCount: 2,
    failedCount: 1,
    average: 5,
    passRate: 66.7,
    histogram: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    attendance: { present: 1, absent: 1, excused: 1 },
  });
  assert.equal(body.rows.length, 4);
  assert.equal(body.rows.some((row) => row.enrollmentId === e5), false);

  await publishGrades(fixture, course.id, teacherAuth.token);
  await saveScores(fixture, course.id, teacherAuth.token, [
    { enrollmentId: e1, componentId: midterm.id, value: 6 },
    { enrollmentId: e1, componentId: finalExam.id, value: 6 },
  ]);

  const draftStatsRes = await fixture.request(`/classes/${course.id}/stats`, {
    token: teacherAuth.token,
  });
  assert.equal(draftStatsRes.status, 200);
  const draftStats = (await draftStatsRes.json()).stats;
  assert.equal(draftStats.passedCount, 3);
  assert.equal(draftStats.failedCount, 0);
  assert.equal(draftStats.average, 7);
  assert.equal(draftStats.passRate, 100);
  assert.deepEqual(draftStats.histogram, [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1]);
});

test('Xuất Excel OOXML đúng MIME, cấu trúc ZIP, XML escape, điểm 0, ô trống và không sinh công thức', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const formulaStudent = await fixture.createUser('STUDENT', {
    fullName: '=SUM(A1:A2) & <Nguyễn "Văn" \'An\'>',
  });
  const missingStudent = await fixture.createUser('STUDENT', {
    fullName: '+1+1@cmd|\'/C calc\'',
  });
  const withdrawnStudent = await fixture.createUser('STUDENT', {
    fullName: 'Trần Thị Bảo Lưu',
  });

  const teacherAuth = await fixture.login(fixture.teacher);
  const sFormulaAuth = await fixture.login(formulaStudent);
  const sMissingAuth = await fixture.login(missingStudent);
  const sWithdrawnAuth = await fixture.login(withdrawnStudent);

  const course = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
  });

  const eFormula = await enrollStudent(fixture, course.id, sFormulaAuth.token);
  const eMissing = await enrollStudent(fixture, course.id, sMissingAuth.token);
  const eWithdrawn = await enrollStudent(fixture, course.id, sWithdrawnAuth.token);

  const gb = await setComponents(fixture, course.id, teacherAuth.token, [
    { name: 'Điểm <GK> & "BT"', weight: 40 },
    { name: 'Cuối kỳ', weight: 60 },
  ]);
  const [midterm, finalExam] = gb.components;

  await saveScores(fixture, course.id, teacherAuth.token, [
    { enrollmentId: eFormula, componentId: midterm.id, value: 0 },
    { enrollmentId: eFormula, componentId: finalExam.id, value: 0 },
    { enrollmentId: eMissing, componentId: midterm.id, value: 8.5 },
    { enrollmentId: eWithdrawn, componentId: midterm.id, value: 9 },
    { enrollmentId: eWithdrawn, componentId: finalExam.id, value: 9 },
  ]);

  const withdrawRes = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'DELETE',
    token: sWithdrawnAuth.token,
  });
  assert.equal(withdrawRes.status, 200);

  const downloadXlsx = async () => {
    const res = await fixture.request(`/classes/${course.id}/grades.xlsx`, {
      token: teacherAuth.token,
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type')?.startsWith(XLSX_MIME), true);
    assert.match(
      res.headers.get('content-disposition') || '',
      /^attachment; filename="[A-Za-z0-9._-]+\.xlsx"$/,
    );
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const buf = Buffer.from(await res.arrayBuffer());
    return readZip(buf);
  };

  const zipUnpublished = await downloadXlsx();
  for (const requiredFile of [
    '[Content_Types].xml',
    '_rels/.rels',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/styles.xml',
    'xl/worksheets/sheet1.xml',
  ]) {
    assert.equal(zipUnpublished.has(requiredFile), true, `Thiếu tệp OOXML: ${requiredFile}`);
  }

  assert.equal(zipUnpublished.get('xl/workbook.xml').includes('name="Bảng điểm"'), true);

  const sheetXml = zipUnpublished.get('xl/worksheets/sheet1.xml');
  assert.equal(/<f[\s>]/.test(sheetXml), false, 'Không được chứa thẻ công thức Excel.');
  assert.equal(sheetXml.includes('Mã sinh viên'), true);
  assert.equal(sheetXml.includes('Họ và tên'), true);
  assert.equal(sheetXml.includes('Điểm &lt;GK&gt; &amp; &quot;BT&quot; (40%)'), true);
  assert.equal(sheetXml.includes('Tổng kết'), true);
  assert.equal(sheetXml.includes('Kết quả'), true);
  assert.equal(sheetXml.includes('Trạng thái công bố'), true);
  assert.equal(sheetXml.includes(withdrawnStudent.code), false);

  const rows = extractRows(sheetXml);
  assert.equal(rows.length, 3);

  const formulaRow = rows.find((row) => row.xml.includes(formulaStudent.code));
  assert.ok(formulaRow);
  assert.equal(
    formulaRow.xml.includes(
      `t="inlineStr"><is><t>=SUM(A1:A2) &amp; &lt;Nguyễn &quot;Văn&quot; &apos;An&apos;&gt;</t></is></c>`,
    ),
    true,
  );
  assert.equal(formulaRow.xml.includes(`<c r="C${formulaRow.number}" t="n"><v>0</v></c>`), true);
  assert.equal(formulaRow.xml.includes(`<c r="D${formulaRow.number}" t="n"><v>0</v></c>`), true);
  assert.equal(formulaRow.xml.includes(`<c r="E${formulaRow.number}" t="n"><v>0</v></c>`), true);
  assert.equal(formulaRow.xml.includes('Chưa đạt'), true);
  assert.equal(formulaRow.xml.includes('Chưa công bố'), true);

  const missingRow = rows.find((row) => row.xml.includes(missingStudent.code));
  assert.ok(missingRow);
  assert.equal(
    missingRow.xml.includes(
      't="inlineStr"><is><t>+1+1@cmd|&apos;/C calc&apos;</t></is></c>',
    ),
    true,
  );
  assert.equal(missingRow.xml.includes(`<c r="C${missingRow.number}" t="n"><v>8.5</v></c>`), true);
  assert.equal(missingRow.xml.includes(`r="D${missingRow.number}"`), false);
  assert.equal(missingRow.xml.includes(`r="E${missingRow.number}"`), false);
  assert.equal(missingRow.xml.includes('Chưa có điểm'), true);

  await publishGrades(fixture, course.id, teacherAuth.token);
  const zipPublished = await downloadXlsx();
  assert.equal(zipPublished.get('xl/worksheets/sheet1.xml').includes('Đã công bố'), true);

  await saveScores(fixture, course.id, teacherAuth.token, [
    { enrollmentId: eMissing, componentId: finalExam.id, value: 9 },
  ]);
  const zipChanged = await downloadXlsx();
  assert.equal(
    zipChanged.get('xl/worksheets/sheet1.xml').includes('Bản nháp mới chưa công bố'),
    true,
  );
});

test('Kiểm soát quyền theo vai trò, lớp phụ trách và hiệu lực ngay sau phân công lại', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const newTeacher = await fixture.createUser('TEACHER');
  const teacherAuth = await fixture.login(fixture.teacher);
  const newTeacherAuth = await fixture.login(newTeacher);
  const studentAuth = await fixture.login(fixture.student);
  const adminAuth = await fixture.login(fixture.admin);

  const course = await fixture.createClass({ isOpen: true });
  await enrollStudent(fixture, course.id, studentAuth.token);

  for (const path of [`/classes/${course.id}/stats`, `/classes/${course.id}/grades.xlsx`]) {
    const unauth = await fixture.request(path);
    assert.equal(unauth.status, 401);
    assert.equal((await unauth.json()).code, 'UNAUTHENTICATED');

    for (const token of [newTeacherAuth.token, studentAuth.token, adminAuth.token]) {
      const denied = await fixture.request(path, { token });
      assert.equal(denied.status, 403);
      assert.equal(denied.headers.get('content-type')?.includes('application/json'), true);
      assert.equal((await denied.json()).code, 'FORBIDDEN');
    }
  }

  const badUuid = await fixture.request('/classes/not-a-uuid/stats', {
    token: teacherAuth.token,
  });
  assert.equal(badUuid.status, 400);
  assert.equal((await badUuid.json()).code, 'VALIDATION');

  const missing = await fixture.request(`/classes/${MISSING_ID}/grades.xlsx`, {
    token: teacherAuth.token,
  });
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).code, 'NOT_FOUND');

  const reassignRes = await fixture.request(`/admin/classes/${course.id}/teacher`, {
    method: 'PUT',
    token: adminAuth.token,
    body: { teacherId: newTeacher.id },
  });
  assert.equal(reassignRes.status, 200);

  for (const path of [`/classes/${course.id}/stats`, `/classes/${course.id}/grades.xlsx`]) {
    const oldTeacherDenied = await fixture.request(path, { token: teacherAuth.token });
    assert.equal(oldTeacherDenied.status, 403);
    assert.equal((await oldTeacherDenied.json()).code, 'FORBIDDEN');

    const newTeacherAllowed = await fixture.request(path, { token: newTeacherAuth.token });
    assert.equal(newTeacherAllowed.status, 200);
  }
});
