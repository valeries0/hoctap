const { GROUP_SIZE, majors: studentMajors } = require('./demoCohorts');

function buildOrganization(prefix, idOf) {
  function unit(scope, key, name, facultyKey) {
    return {
      id: idOf(scope, key),
      code: `${prefix}_${key}`,
      name,
      ...(facultyKey && { facultyId: idOf('faculty', facultyKey) }),
    };
  }

  const faculties = [
    unit('faculty', 'CNTT', 'Khoa Công nghệ thông tin'),
    unit('faculty', 'DL', 'Khoa Khoa học dữ liệu'),
    unit('faculty', 'VT', 'Khoa Điện tử viễn thông'),
  ];
  const majors = [
    unit('major', 'KTPM', studentMajors[0], 'CNTT'),
    unit('major', 'KHDL', studentMajors[1], 'DL'),
    unit('major', 'MMT', studentMajors[2], 'VT'),
    unit('major', 'HTTT', 'Hệ thống thông tin', 'CNTT'),
  ];
  const homerooms = [
    ['D25PM01', 'KTPM', 'GV1'],
    ['D25DL01', 'KHDL', 'GV2'],
    ['D25MM01', 'MMT', 'GV8'],
  ].map(([key, majorKey, advisor]) => ({
    id: idOf('homeroom', key),
    code: `${prefix}_${key}`,
    cohort: 'D25',
    majorId: idOf('major', majorKey),
    advisorId: idOf('user', advisor),
  }));

  // Giảng viên, lớp tín chỉ và bộ môn có phân công độc lập.
  // Ví dụ GV1 thuộc Web nhưng dạy CS102 của khoa Khoa học dữ liệu cho sinh viên KTPM.
  const teachers = new Map();
  const memberships = [];
  const courses = new Map();
  function department(key, name, faculty, staff, subjects) {
    const row = unit('department', key, name, faculty);
    for (const teacher of staff) {
      if (!teachers.has(teacher)) teachers.set(teacher, { facultyId: row.facultyId });
      memberships.push({ teacherId: idOf('user', teacher), departmentId: row.id });
    }
    for (const subject of subjects) courses.set('CS' + subject, row.id);
    return row;
  }

  const departments = [
    department('WEB', 'Bộ môn Web', 'CNTT', ['GV1', 'GV3'], [101, 203, 303]),
    department('PM', 'Bộ môn Công nghệ phần mềm', 'CNTT', ['GV4', 'GV5'], [201, 202, 210, 301, 302, 304, 401]),
    department('CSDL', 'Bộ môn Cơ sở dữ liệu', 'DL', ['GV2', 'GV7', 'GV1'], [102, 211, 306, 307, 308]),
    department('AI', 'Bộ môn Trí tuệ nhân tạo', 'DL', ['GV6'], [103, 305, 402]),
    department('MVT', 'Bộ môn Mạng và truyền thông', 'VT', ['GV8'], [212, 309, 310, 311, 312, 403]),
  ];

  function affiliation({ key, role }) {
    if (role === 'TEACHER') return teachers.get(key);
    if (role !== 'STUDENT') return {};
    const room = homerooms[Math.floor((Number(key.slice(2)) - 1) / GROUP_SIZE)];
    return { majorId: room.majorId, homeroomId: room.id };
  }

  return { faculties, majors, departments, memberships, homerooms, affiliation, courses };
}

module.exports = { buildOrganization };
