const { createHash } = require('node:crypto');
const { calculate } = require('../src/services/gradeMath');
const { extraUsers, extraClasses, studentProfile } = require('./demoCohorts');
const { buildOrganization } = require('./demoOrganization');

const DEFAULT_NAMESPACE = 'DEMO';

function normalizeNamespace(rawNamespace = DEFAULT_NAMESPACE) {
  if (typeof rawNamespace !== 'string') {
    throw new Error('Namespace dữ liệu mẫu phải là chuỗi không rỗng.');
  }
  const raw = rawNamespace.trim();
  if (!raw) {
    throw new Error('Namespace dữ liệu mẫu không được để trống.');
  }
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  const hashTag = createHash('sha256').update(raw).digest('hex').slice(0, 8).toUpperCase();
  let prefix;
  if (cleaned.length >= 2 && cleaned.length <= 20 && cleaned === raw.toUpperCase()) {
    prefix = cleaned;
  } else if (cleaned.length >= 1) {
    prefix = `${cleaned.slice(0, 11)}_${hashTag}`;
  } else {
    prefix = `NS_${hashTag}`;
  }
  return {
    raw,
    prefix,
    emailTag: prefix.toLowerCase(),
  };
}

function deterministicUuid(namespaceKey, scope, key) {
  const bytes = createHash('sha256')
    .update(`${namespaceKey}\0${scope}\0${key}`)
    .digest()
    .subarray(0, 16);
  // Định dạng UUID phiên bản 5 (RFC 4122) xác định theo namespace và khóa bản ghi.
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function utcDate(dateStr) {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function utcTime(isoStr) {
  return new Date(isoStr);
}

function formatDecimal(value) {
  return Number(value).toFixed(2);
}

const USER_SPECS = [
  {
    key: 'AD1',
    slug: 'admin',
    fullName: 'Nguyễn Minh Quân',
    phone: '0901000001',
    role: 'ADMIN',
    createdAt: '2025-12-01T01:00:00.000Z',
  },
  {
    key: 'GV1',
    slug: 'gv.ha',
    fullName: 'Trần Thu Hà',
    phone: '0901000011',
    role: 'TEACHER',
    createdAt: '2025-12-01T01:05:00.000Z',
  },
  {
    key: 'GV2',
    slug: 'gv.nam',
    fullName: 'Lê Hoàng Nam',
    phone: '0901000012',
    role: 'TEACHER',
    createdAt: '2025-12-01T01:10:00.000Z',
  },
  {
    key: 'SV1',
    slug: 'sv.huy',
    fullName: 'Phạm Gia Huy',
    phone: '0901000101',
    role: 'STUDENT',
    createdAt: '2025-12-01T01:15:00.000Z',
  },
  {
    key: 'SV2',
    slug: 'sv.linh',
    fullName: 'Vũ Thảo Linh',
    phone: '0901000102',
    role: 'STUDENT',
    createdAt: '2025-12-01T01:20:00.000Z',
  },
  {
    key: 'SV3',
    slug: 'sv.bao',
    fullName: 'Đặng Quốc Bảo',
    phone: '0901000103',
    role: 'STUDENT',
    createdAt: '2025-12-01T01:25:00.000Z',
  },
  {
    key: 'SV4',
    slug: 'sv.vy',
    fullName: 'Bùi Khánh Vy',
    phone: '0901000104',
    role: 'STUDENT',
    createdAt: '2025-12-01T01:30:00.000Z',
  },
  {
    key: 'SV5',
    slug: 'sv.anh',
    fullName: 'Hoàng Đức Anh',
    phone: '0901000105',
    role: 'STUDENT',
    createdAt: '2025-12-01T01:35:00.000Z',
  },
  {
    key: 'SV6',
    slug: 'sv.truc',
    fullName: 'Ngô Thanh Trúc',
    phone: '0901000106',
    role: 'STUDENT',
    createdAt: '2025-12-01T01:40:00.000Z',
  },
  ...extraUsers,
];

const CLASS_SPECS = [
  {
    key: 'CS101',
    name: 'Lập trình Web cơ bản',
    semester: 'HK1',
    academicYear: '2026-2027',
    startsOn: '2026-09-07',
    endsOn: '2027-01-15',
    capacity: 30,
    isOpen: true,
    teacherKey: 'GV1',
    gradeVersion: 2,
    publishedVersion: 1,
    publishedAt: '2026-11-20T09:00:00.000Z',
    createdAt: '2026-08-15T02:00:00.000Z',
    slots: [
      { weekday: 1, startMinute: 480, endMinute: 600 },
      { weekday: 3, startMinute: 480, endMinute: 600 },
    ],
    enrollments: [
      { studentKey: 'SV1', joinedAt: '2026-09-01T02:00:00.000Z', withdrawnAt: null },
      { studentKey: 'SV2', joinedAt: '2026-09-01T02:05:00.000Z', withdrawnAt: null },
      { studentKey: 'SV3', joinedAt: '2026-09-01T02:10:00.000Z', withdrawnAt: null },
      { studentKey: 'SV4', joinedAt: '2026-09-01T02:15:00.000Z', withdrawnAt: null },
      { studentKey: 'SV5', joinedAt: '2026-09-01T02:20:00.000Z', withdrawnAt: null },
      {
        studentKey: 'SV6',
        joinedAt: '2026-09-01T02:25:00.000Z',
        withdrawnAt: '2026-10-05T03:00:00.000Z',
      },
    ],
    sessions: [
      {
        date: '2026-09-14',
        version: 1,
        attendances: {
          SV1: 'PRESENT',
          SV2: 'PRESENT',
          SV3: 'ABSENT',
          SV4: 'EXCUSED',
          SV5: 'PRESENT',
          SV6: 'PRESENT',
        },
      },
      {
        date: '2026-09-21',
        version: 1,
        attendances: {
          SV1: 'PRESENT',
          SV2: 'ABSENT',
          SV3: 'PRESENT',
          SV4: 'PRESENT',
          SV5: 'EXCUSED',
          SV6: 'ABSENT',
        },
      },
      {
        date: '2026-09-28',
        version: 1,
        attendances: {
          SV1: 'ABSENT',
          SV2: 'PRESENT',
          SV3: 'PRESENT',
          SV4: 'ABSENT',
          // SV5 cố tình để chưa ghi nhận để hiển thị đủ trạng thái chuyên cần.
        },
      },
    ],
    components: [
      { key: 'cc', name: 'Chuyên cần', weight: 10, position: 0 },
      { key: 'gk', name: 'Giữa kỳ', weight: 30, position: 1 },
      { key: 'ck', name: 'Cuối kỳ', weight: 60, position: 2 },
    ],
    // Điểm nháp hiện tại sau khi sửa bản nháp kể từ lần công bố v1.
    draftScores: {
      SV1: { cc: 9, gk: 8.5, ck: 9.2 },
      SV2: { cc: 8, gk: 7, ck: 8 },
      SV3: { cc: 6, gk: 5, ck: 4.75 },
      SV4: { cc: 5, gk: 4, ck: 3.5 },
      SV5: { cc: 8, gk: 7.5, ck: 7 },
      // Điểm bảo lưu của SV6 trước khi rút lớp.
      SV6: { cc: 7.5, gk: 6.5 },
    },
    publications: [
      {
        version: 1,
        publisherKey: 'GV1',
        createdAt: '2026-11-20T09:00:00.000Z',
        activeStudentKeys: ['SV1', 'SV2', 'SV3', 'SV4', 'SV5'],
        // Snapshot tại thời điểm công bố v1: SV2 có cuối kỳ 6.5, SV5 thiếu điểm cuối kỳ.
        snapshotScores: {
          SV1: { cc: 9, gk: 8.5, ck: 9.2 },
          SV2: { cc: 8, gk: 7, ck: 6.5 },
          SV3: { cc: 6, gk: 5, ck: 4.75 },
          SV4: { cc: 5, gk: 4, ck: 3.5 },
          SV5: { cc: 8, gk: 7.5 },
        },
        readAtByStudent: {
          SV1: '2026-11-20T10:30:00.000Z',
        },
      },
    ],
  },
  {
    key: 'CS102',
    name: 'Cơ sở dữ liệu ứng dụng',
    semester: 'HK1',
    academicYear: '2026-2027',
    startsOn: '2026-09-07',
    endsOn: '2027-01-15',
    capacity: 2,
    isOpen: true,
    teacherKey: 'GV1',
    gradeVersion: 1,
    publishedVersion: null,
    publishedAt: null,
    createdAt: '2026-08-15T02:10:00.000Z',
    slots: [
      { weekday: 2, startMinute: 810, endMinute: 930 },
      { weekday: 4, startMinute: 810, endMinute: 930 },
    ],
    enrollments: [
      { studentKey: 'SV1', joinedAt: '2026-09-01T03:00:00.000Z', withdrawnAt: null },
      { studentKey: 'SV2', joinedAt: '2026-09-01T03:05:00.000Z', withdrawnAt: null },
    ],
    sessions: [
      {
        date: '2026-09-15',
        version: 1,
        attendances: {
          SV1: 'PRESENT',
          SV2: 'EXCUSED',
        },
      },
      {
        date: '2026-09-22',
        version: 1,
        attendances: {
          SV1: 'PRESENT',
          SV2: 'ABSENT',
        },
      },
    ],
    components: [
      { key: 'th', name: 'Thực hành', weight: 40, position: 0 },
      { key: 'ck', name: 'Cuối kỳ', weight: 60, position: 1 },
    ],
    draftScores: {
      SV1: { th: 8.5, ck: 8 },
      SV2: { th: 7 },
    },
    publications: [],
  },
  {
    key: 'CS103',
    name: 'Trí tuệ nhân tạo nhập môn',
    semester: 'HK1',
    academicYear: '2026-2027',
    startsOn: '2026-09-07',
    endsOn: '2027-01-15',
    capacity: 25,
    isOpen: true,
    teacherKey: 'GV2',
    gradeVersion: 0,
    publishedVersion: null,
    publishedAt: null,
    createdAt: '2026-08-15T02:20:00.000Z',
    // Trùng khung giờ Thứ 2 (09:00-11:00) với CS101 (08:00-10:00).
    slots: [
      { weekday: 1, startMinute: 540, endMinute: 660 },
    ],
    enrollments: [
      { studentKey: 'SV6', joinedAt: '2026-10-06T02:00:00.000Z', withdrawnAt: null },
    ],
    sessions: [],
    components: [],
    draftScores: {},
    publications: [],
  },
  {
    key: 'CS201',
    name: 'Cấu trúc dữ liệu và giải thuật',
    semester: 'HK2',
    academicYear: '2025-2026',
    startsOn: '2026-01-12',
    endsOn: '2026-05-15',
    capacity: 30,
    isOpen: false,
    teacherKey: 'GV2',
    gradeVersion: 2,
    publishedVersion: 2,
    publishedAt: '2026-05-25T08:00:00.000Z',
    createdAt: '2025-12-20T02:00:00.000Z',
    slots: [
      { weekday: 2, startMinute: 480, endMinute: 600 },
      { weekday: 5, startMinute: 480, endMinute: 600 },
    ],
    enrollments: [
      { studentKey: 'SV1', joinedAt: '2026-01-05T02:00:00.000Z', withdrawnAt: null },
      { studentKey: 'SV2', joinedAt: '2026-01-05T02:05:00.000Z', withdrawnAt: null },
      { studentKey: 'SV3', joinedAt: '2026-01-05T02:10:00.000Z', withdrawnAt: null },
      { studentKey: 'SV4', joinedAt: '2026-01-05T02:15:00.000Z', withdrawnAt: null },
      { studentKey: 'SV6', joinedAt: '2026-01-05T02:20:00.000Z', withdrawnAt: null },
    ],
    sessions: [
      {
        date: '2026-01-20',
        version: 1,
        attendances: {
          SV1: 'PRESENT',
          SV2: 'PRESENT',
          SV3: 'PRESENT',
          SV4: 'ABSENT',
          SV6: 'PRESENT',
        },
      },
      {
        date: '2026-01-27',
        version: 1,
        attendances: {
          SV1: 'PRESENT',
          SV2: 'EXCUSED',
          SV3: 'ABSENT',
          SV4: 'PRESENT',
          SV6: 'PRESENT',
        },
      },
    ],
    components: [
      { key: 'bt', name: 'Bài tập', weight: 20, position: 0 },
      { key: 'gk', name: 'Giữa kỳ', weight: 30, position: 1 },
      { key: 'ck', name: 'Cuối kỳ', weight: 50, position: 2 },
    ],
    draftScores: {
      SV1: { bt: 9, gk: 8, ck: 8.5 },
      SV2: { bt: 7.5, gk: 7, ck: 7.5 },
      SV3: { bt: 6.5, gk: 6, ck: 7 },
      // SV4 có điểm 0 ở Bài tập để phân biệt điểm 0 với thiếu điểm.
      SV4: { bt: 0, gk: 4.5, ck: 4 },
      SV6: { bt: 10, gk: 9.5, ck: 10 },
    },
    publications: [
      {
        version: 1,
        publisherKey: 'GV2',
        createdAt: '2026-05-20T08:00:00.000Z',
        activeStudentKeys: ['SV1', 'SV2', 'SV3', 'SV4', 'SV6'],
        snapshotScores: {
          SV1: { bt: 9, gk: 8, ck: 8.5 },
          SV2: { bt: 7.5, gk: 7, ck: 7.5 },
          SV3: { bt: 6.5, gk: 6, ck: 5.5 },
          SV4: { bt: 0, gk: 4.5, ck: 4 },
          SV6: { bt: 10, gk: 9.5, ck: 10 },
        },
        readAtByStudent: {
          SV1: '2026-05-20T09:00:00.000Z',
          SV2: '2026-05-20T09:15:00.000Z',
          SV3: '2026-05-20T09:30:00.000Z',
          SV4: '2026-05-20T09:45:00.000Z',
          SV6: '2026-05-20T10:00:00.000Z',
        },
      },
      {
        version: 2,
        publisherKey: 'GV2',
        createdAt: '2026-05-25T08:00:00.000Z',
        activeStudentKeys: ['SV1', 'SV2', 'SV3', 'SV4', 'SV6'],
        snapshotScores: {
          SV1: { bt: 9, gk: 8, ck: 8.5 },
          SV2: { bt: 7.5, gk: 7, ck: 7.5 },
          SV3: { bt: 6.5, gk: 6, ck: 7 },
          SV4: { bt: 0, gk: 4.5, ck: 4 },
          SV6: { bt: 10, gk: 9.5, ck: 10 },
        },
        readAtByStudent: {
          SV1: '2026-05-25T09:00:00.000Z',
          SV6: '2026-05-25T09:30:00.000Z',
        },
      },
    ],
  },
  {
    key: 'CS202',
    name: 'Phân tích thiết kế hệ thống',
    semester: 'HK2',
    academicYear: '2025-2026',
    startsOn: '2026-01-12',
    endsOn: '2026-05-15',
    capacity: 25,
    isOpen: false,
    teacherKey: 'GV1',
    gradeVersion: 1,
    publishedVersion: 1,
    publishedAt: '2026-05-22T07:30:00.000Z',
    createdAt: '2025-12-20T02:10:00.000Z',
    slots: [
      { weekday: 3, startMinute: 810, endMinute: 930 },
    ],
    enrollments: [
      { studentKey: 'SV1', joinedAt: '2026-01-05T03:00:00.000Z', withdrawnAt: null },
      { studentKey: 'SV3', joinedAt: '2026-01-05T03:05:00.000Z', withdrawnAt: null },
      { studentKey: 'SV5', joinedAt: '2026-01-05T03:10:00.000Z', withdrawnAt: null },
    ],
    sessions: [
      {
        date: '2026-01-21',
        version: 1,
        attendances: {
          SV1: 'PRESENT',
          SV3: 'PRESENT',
          SV5: 'ABSENT',
        },
      },
    ],
    components: [
      { key: 'da', name: 'Đồ án', weight: 50, position: 0 },
      { key: 'vd', name: 'Vấn đáp', weight: 50, position: 1 },
    ],
    draftScores: {
      SV1: { da: 8.5, vd: 9 },
      SV3: { da: 7, vd: 6.5 },
      SV5: { da: 4, vd: 4.5 },
    },
    publications: [
      {
        version: 1,
        publisherKey: 'GV1',
        createdAt: '2026-05-22T07:30:00.000Z',
        activeStudentKeys: ['SV1', 'SV3', 'SV5'],
        snapshotScores: {
          SV1: { da: 8.5, vd: 9 },
          SV3: { da: 7, vd: 6.5 },
          SV5: { da: 4, vd: 4.5 },
        },
        readAtByStudent: {
          SV1: '2026-05-22T08:00:00.000Z',
          SV3: '2026-05-22T08:30:00.000Z',
        },
      },
    ],
  },
  {
    key: 'CS203',
    name: 'Phát triển ứng dụng di động',
    semester: 'HK2',
    academicYear: '2026-2027',
    startsOn: '2027-02-01',
    endsOn: '2027-05-30',
    capacity: 20,
    isOpen: true,
    teacherKey: 'GV2',
    gradeVersion: 0,
    publishedVersion: null,
    publishedAt: null,
    createdAt: '2026-11-01T02:00:00.000Z',
    slots: [
      { weekday: 4, startMinute: 480, endMinute: 600 },
    ],
    enrollments: [
      { studentKey: 'SV4', joinedAt: '2026-11-10T02:00:00.000Z', withdrawnAt: null },
    ],
    sessions: [],
    components: [],
    draftScores: {},
    publications: [],
  },
  ...extraClasses,
];

function legacyProfile(spec) {
  if (spec.role === 'STUDENT') return studentProfile(Number(spec.key.slice(2)));
  const i = spec.role === 'ADMIN' ? 0 : Number(spec.key.slice(2));
  const [province, district, ward] = require('./campusNames').places[i * 2];
  return {
    gender: [1, 4, 6, 8].includes(i) ? 'Nữ' : 'Nam', birthDate: (1976 + i * 2) + '-0' + (i + 1) + '-15',
    nationality: 'Việt Nam', ethnicity: 'Kinh', religion: 'Không', birthType: 'Trong nước',
    birthProvince: province, hometownProvince: province, hometownDistrict: district, hometownWard: ward,
    permanentProvince: province, permanentDistrict: district, permanentWard: ward,
    permanentAddress: 'Căn ' + (201 + i) + ', Khu nhà công vụ mẫu',
  };
}

function buildDemoDataset(rawNamespace = DEFAULT_NAMESPACE, passwordHash, expanded = true) {
  if (typeof passwordHash !== 'string' || !passwordHash) {
    throw new Error('Thiếu mã băm mật khẩu để dựng dữ liệu mẫu.');
  }
  const ns = normalizeNamespace(rawNamespace);
  const idOf = (scope, key) => deterministicUuid(ns.raw, scope, key);

  const org = buildOrganization(ns.prefix, idOf);
  const added = expanded ? require('./campus').campus(ns.prefix, idOf, org) : { users: [], classes: [] };
  const { faculties, majors, departments, memberships, homerooms, affiliation, courses } = org;
  const users = [];
  const userByKey = new Map();
  const accounts = { admin: null, teachers: [], students: [] };

  for (const spec of [...USER_SPECS, ...added.users]) {
    const id = idOf('user', spec.key);
    const code = `${ns.prefix}_${spec.key}`;
    const email = `${spec.slug}.${ns.emailTag}@demo.hoctap.invalid`;
    const createdAt = utcTime(spec.createdAt);
    const record = {
      id,
      code,
      email,
      fullName: spec.fullName,
      phone: spec.phone,
      ...(spec.assignment ?? affiliation(spec)),
      profile: spec.profile ?? legacyProfile(spec),
      passwordHash,
      role: spec.role,
      locked: false,
      createdAt,
      updatedAt: createdAt,
    };
    users.push(record);
    userByKey.set(spec.key, record);

    const summary = {
      key: spec.key,
      id,
      code,
      email,
      fullName: spec.fullName,
      role: spec.role,
    };
    if (spec.role === 'ADMIN') accounts.admin = summary;
    else if (spec.role === 'TEACHER') accounts.teachers.push(summary);
    else accounts.students.push(summary);
  }

  const classes = [];
  const slots = [];
  const enrollments = [];
  const sessions = [];
  const attendances = [];
  const components = [];
  const scores = [];
  const publications = [];
  const publicationResults = [];
  const notifications = [];

  for (const spec of [...CLASS_SPECS, ...added.classes]) {
    const classId = idOf('class', spec.key);
    const teacher = userByKey.get(spec.teacherKey);
    const classCreatedAt = utcTime(spec.createdAt);
    const publishedAt = spec.publishedAt ? utcTime(spec.publishedAt) : null;

    classes.push({
      id: classId,
      code: `${ns.prefix}_${spec.key}`,
      name: spec.name,
      semester: spec.semester,
      academicYear: spec.academicYear,
      startsOn: utcDate(spec.startsOn),
      endsOn: utcDate(spec.endsOn),
      credits: 2 + (parseInt(classId.slice(0, 8), 16) % 3),
      capacity: spec.capacity,
      isOpen: spec.isOpen,
      teacherId: teacher.id,
      departmentId: courses.get(spec.key),
      gradeVersion: spec.gradeVersion,
      publishedVersion: spec.publishedVersion,
      publishedAt,
      createdAt: classCreatedAt,
      updatedAt: publishedAt ?? classCreatedAt,
    });

    for (const slot of spec.slots) {
      slots.push({
        id: idOf('slot', `${spec.key}:${slot.weekday}:${slot.startMinute}:${slot.endMinute}`),
        classId,
        weekday: slot.weekday,
        startMinute: slot.startMinute,
        endMinute: slot.endMinute,
        createdAt: classCreatedAt,
      });
    }

    const enrollmentByStudentKey = new Map();
    for (const enrollmentSpec of spec.enrollments) {
      const student = userByKey.get(enrollmentSpec.studentKey);
      const enrollmentId = idOf('enrollment', `${spec.key}:${enrollmentSpec.studentKey}`);
      const joinedAt = utcTime(enrollmentSpec.joinedAt);
      const withdrawnAt = enrollmentSpec.withdrawnAt ? utcTime(enrollmentSpec.withdrawnAt) : null;
      const enrollment = {
        id: enrollmentId,
        classId,
        studentId: student.id,
        joinedAt,
        withdrawnAt,
        createdAt: joinedAt,
        updatedAt: withdrawnAt ?? joinedAt,
      };
      enrollments.push(enrollment);
      enrollmentByStudentKey.set(enrollmentSpec.studentKey, enrollment);
    }

    for (const sessionSpec of spec.sessions) {
      const sessionId = idOf('session', `${spec.key}:${sessionSpec.date}`);
      const sessionCreatedAt = utcTime(`${sessionSpec.date}T01:00:00.000Z`);
      sessions.push({
        id: sessionId,
        classId,
        date: utcDate(sessionSpec.date),
        version: sessionSpec.version,
        createdAt: sessionCreatedAt,
        updatedAt: sessionCreatedAt,
      });

      for (const [studentKey, status] of Object.entries(sessionSpec.attendances)) {
        const enrollment = enrollmentByStudentKey.get(studentKey);
        attendances.push({
          id: idOf('attendance', `${spec.key}:${sessionSpec.date}:${studentKey}`),
          classId,
          sessionId,
          enrollmentId: enrollment.id,
          status,
          createdAt: sessionCreatedAt,
          updatedAt: sessionCreatedAt,
        });
      }
    }

    const componentDtos = [];
    const componentIdByKey = new Map();
    for (const componentSpec of spec.components) {
      const componentId = idOf('component', `${spec.key}:${componentSpec.key}`);
      components.push({
        id: componentId,
        classId,
        name: componentSpec.name,
        weight: formatDecimal(componentSpec.weight),
        position: componentSpec.position,
        createdAt: classCreatedAt,
        updatedAt: classCreatedAt,
      });
      componentIdByKey.set(componentSpec.key, componentId);
      componentDtos.push({
        id: componentId,
        name: componentSpec.name,
        weight: componentSpec.weight,
        position: componentSpec.position,
      });
    }

    const draftTime = spec.gradedAt
      ? utcTime(spec.gradedAt)
      : new Date((publishedAt ?? classCreatedAt).getTime() + 3600000);

    for (const [studentKey, scoreByComp] of Object.entries(spec.draftScores)) {
      const enrollment = enrollmentByStudentKey.get(studentKey);
      for (const [compKey, value] of Object.entries(scoreByComp)) {
        if (value === null || value === undefined) continue;
        const componentId = componentIdByKey.get(compKey);
        scores.push({
          id: idOf('score', `${spec.key}:${studentKey}:${compKey}`),
          classId,
          enrollmentId: enrollment.id,
          componentId,
          value: formatDecimal(value),
          createdAt: draftTime,
          updatedAt: draftTime,
        });
      }
    }

    for (const pubSpec of spec.publications) {
      const publicationId = idOf('publication', `${spec.key}:v${pubSpec.version}`);
      const publisher = userByKey.get(pubSpec.publisherKey);
      const pubTime = utcTime(pubSpec.createdAt);

      publications.push({
        id: publicationId,
        classId,
        version: pubSpec.version,
        publisherId: publisher.id,
        createdAt: pubTime,
      });

      for (const studentKey of pubSpec.activeStudentKeys) {
        const enrollment = enrollmentByStudentKey.get(studentKey);
        const student = userByKey.get(studentKey);
        const rawSnapshot = pubSpec.snapshotScores[studentKey] ?? {};
        const scoreMap = new Map();
        for (const [compKey, value] of Object.entries(rawSnapshot)) {
          if (value !== null && value !== undefined) {
            scoreMap.set(componentIdByKey.get(compKey), value);
          }
        }
        const calc = calculate(componentDtos, scoreMap);
        const resultId = idOf('result', `${spec.key}:v${pubSpec.version}:${studentKey}`);

        publicationResults.push({
          id: resultId,
          classId,
          publicationId,
          enrollmentId: enrollment.id,
          details: calc.details,
          finalScore: calc.finalScore === null ? null : calc.finalScore.toFixed(1),
          passed: calc.passed,
          createdAt: pubTime,
        });

        const readAtRaw = pubSpec.readAtByStudent?.[studentKey] ?? null;
        notifications.push({
          id: idOf('notification', `${spec.key}:v${pubSpec.version}:${studentKey}`),
          userId: student.id,
          resultId,
          readAt: readAtRaw ? utcTime(readAtRaw) : null,
          createdAt: pubTime,
        });
      }
    }
  }

  return {
    namespace: ns,
    paymentId: key => idOf('payment', key),
    accounts,
    faculties,
    majors,
    departments,
    memberships,
    homerooms,
    users,
    classes,
    slots,
    enrollments,
    sessions,
    attendances,
    components,
    scores,
    publications,
    publicationResults,
    notifications,
  };
}

module.exports = {
  DEFAULT_NAMESPACE,
  normalizeNamespace,
  deterministicUuid,
  buildDemoDataset,
};
