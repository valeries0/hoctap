// Ba nhóm 24 sinh viên. Sáu tài khoản đầu vẫn dùng thông tin của bộ demo ban đầu.
const GROUP_SIZE = 24;
const majors = ['Kỹ thuật phần mềm', 'Khoa học dữ liệu', 'Mạng máy tính'];
const specializations = ['Phát triển phần mềm', 'Phân tích dữ liệu', 'Điện toán đám mây'];
const cities = ['Đà Nẵng', 'Cần Thơ', 'Huế', 'Đà Lạt', 'Quy Nhơn', 'Nha Trang'];
const surnames = ['Lý', 'Đỗ', 'Phan', 'Trần', 'Nguyễn', 'Hồ', 'Võ', 'Lê', 'Cao', 'Đào', 'Vương'];
const givenNames = ['Anh Khoa', 'Minh Châu', 'Hải Đăng', 'Bảo Ngọc', 'Đức Khôi', 'Thu Trang'];
const teachers = ['Đào Văn Sơn', 'Võ Bích Ngân', 'Hồ Duy Minh', 'Nguyễn Mai Phương', 'Phan Đình Lâm', 'Cao Nhã Uyên'];

function studentProfile(number) {
  const group = Math.floor((number - 1) / GROUP_SIZE);
  const city = cities[(number - 1) % cities.length];
  return {
    gender: number % 2 ? 'Nam' : 'Nữ',
    birthDate: new Date(Date.UTC(2005 + group, number % 12, 1 + number % 28)).toISOString().slice(0, 10),
    nationality: 'Việt Nam',
    ethnicity: 'Kinh',
    religion: 'Không',
    birthType: 'Trong nước',
    birthProvince: city,
    hometownProvince: city,
    permanentProvince: city,
    permanentAddress: `Phòng ${100 + number}, Ký túc xá mẫu ${group + 1}`,
    faculty: 'Khoa Công nghệ thông tin',
    program: `Cử nhân ${majors[group]} khóa 2025`,
    major: majors[group],
    specialization: specializations[group],
    studyStatus: 'Đang học',
  };
}

function account(key, fullName, role, phone) {
  return {
    key,
    slug: key.toLowerCase(),
    fullName,
    role,
    phone,
    createdAt: '2025-12-02T01:00:00.000Z',
  };
}

const extraUsers = [
  ...teachers.map((name, i) => account(`GV${i + 3}`, name, 'TEACHER', `090100001${i + 3}`)),
  ...Array.from({ length: GROUP_SIZE * majors.length - 6 }, (_, i) => {
    const name = `${surnames[i % surnames.length]} ${givenNames[i % givenNames.length]}`;
    return account(`SV${i + 7}`, name, 'STUDENT', `0901000${107 + i}`);
  }),
];

const previous = {
  semester: 'HK2', academicYear: '2025-2026', startsOn: '2026-01-12', endsOn: '2026-05-15',
  createdAt: '2025-12-22T02:00:00Z', joinedAt: '2026-01-07T02:00:00Z',
  gradedAt: '2026-05-16T08:00:00Z', publishedAt: '2026-05-18T08:00:00Z',
};
const current = {
  semester: 'HK1', academicYear: '2026-2027', startsOn: '2026-09-07', endsOn: '2027-01-15',
  createdAt: '2026-08-18T02:00:00Z', joinedAt: '2026-09-02T02:00:00Z',
  gradedAt: '2026-12-09T08:00:00Z', publishedAt: '2026-12-11T08:00:00Z',
};
const upcoming = {
  semester: 'HK2', academicYear: '2026-2027', startsOn: '2027-02-01', endsOn: '2027-05-30',
  createdAt: '2026-11-18T02:00:00Z', joinedAt: '2026-11-22T02:00:00Z',
};

// Mã, tên học phần, giảng viên, nhóm, thứ học (1 = thứ Hai), giờ bắt đầu, học kỳ.
const courses = [
  ['CS210', 'Lập trình căn bản với Python', 'GV1', 0, [1, 4], 13, previous],
  ['CS211', 'Xác suất và thống kê', 'GV2', 1, [2, 5], 13, previous],
  ['CS212', 'Kiến trúc máy tính', 'GV8', 2, [3, 6], 8, previous],
  ['CS301', 'Kỹ nghệ phần mềm nâng cao', 'GV1', 0, [2, 5], 9, current],
  ['CS302', 'Kiểm thử phần mềm', 'GV3', 0, [3, 5], 13, current],
  ['CS303', 'Thiết kế trải nghiệm người dùng', 'GV4', 0, [4, 6], 9, current],
  ['CS304', 'Quản lý dự án phần mềm', 'GV5', 0, [1, 6], 13, current],
  ['CS305', 'Học máy ứng dụng', 'GV6', 1, [1, 4], 8, current],
  ['CS306', 'Khai phá dữ liệu', 'GV7', 1, [2, 4], 13, current],
  ['CS307', 'Trực quan hóa dữ liệu', 'GV2', 1, [3, 5], 9, current],
  ['CS308', 'Tối ưu hóa', 'GV8', 1, [5, 6], 13, current],
  ['CS309', 'Hệ điều hành qua thực hành', 'GV4', 2, [1, 3], 13, current],
  ['CS310', 'Mạng máy tính và giao thức Internet', 'GV3', 2, [2, 5], 8, current],
  ['CS311', 'Điện toán đám mây và DevOps', 'GV6', 2, [4, 6], 13, current],
  ['CS312', 'Quản trị hệ thống Linux', 'GV7', 2, [3, 6], 8, current],
  ['CS401', 'Kiến trúc hệ thống phân tán', 'GV3', 0, [1, 3], 9, upcoming],
  ['CS402', 'Thị giác máy tính và xử lý ảnh', 'GV4', 1, [2, 5], 8, upcoming],
  ['CS403', 'Mạng không dây', 'GV5', 2, [4, 6], 13, upcoming],
];

function sessionHistory(startsOn, weekdays, students, offset) {
  const sessions = [];
  for (const week of [0, 2, 4, 6, 8, 10]) {
    for (const day of weekdays) {
      const date = new Date(startsOn);
      date.setUTCDate(date.getUTCDate() + week * 7 + day - 1);
      const attendances = {};
      students.forEach((key, i) => {
        const index = (i + offset + sessions.length * 5) % GROUP_SIZE;
        attendances[key] = index < 2 ? 'ABSENT' : index === 2 ? 'EXCUSED' : 'PRESENT';
      });
      sessions.push({ date: date.toISOString().slice(0, 10), version: 1, attendances });
    }
  }
  return sessions;
}

const components = [
  { key: 'lab', name: 'Thực hành', weight: 20, position: 0 },
  { key: 'mid', name: 'Giữa kỳ', weight: 30, position: 1 },
  { key: 'end', name: 'Cuối kỳ', weight: 50, position: 2 },
];

function gradeRows(students, offset, partial) {
  const scores = {};
  const bases = [3, 4.5, 5, 5.5, 6, 6.5, 7, 7, 7.5, 8, 8.5, 9, 9.5, 10];
  students.forEach((key, i) => {
    const base = bases[(i + offset) % bases.length];
    scores[key] = {
      lab: Math.min(10, base + 1),
      mid: base - (i % 3) * 0.5,
      end: partial && i % 5 === 0 ? null : base,
    };
  });
  return scores;
}

const extraClasses = courses.map(([key, name, teacherKey, group, weekdays, hour, term], index) => {
  const students = Array.from({ length: GROUP_SIZE }, (_, i) => `SV${group * GROUP_SIZE + i + 1}`);
  const publish = term === previous || (term === current && index % 3 === 0);
  const draftScores = term.gradedAt ? gradeRows(students, index, !publish) : {};
  const sessions = term === upcoming ? [] : sessionHistory(term.startsOn, weekdays, students, index);
  if (key === 'CS301') {
    // Buổi trống để thử chiếu và quét QR.
    sessions.push({ date: '2026-12-15', version: 0, attendances: {} });
  }
  return {
    ...term,
    key,
    name,
    teacherKey,
    capacity: [32, 28, 24, 40][index % 4],
    isOpen: term === upcoming || (term === current && index % 2 === 1),
    slots: weekdays.map(weekday => ({ weekday, startMinute: hour * 60, endMinute: hour * 60 + 90 })),
    enrollments: students.map(studentKey => ({ studentKey, joinedAt: term.joinedAt })),
    sessions,
    components: term.gradedAt ? components : [],
    gradeVersion: term.gradedAt ? 1 : 0,
    draftScores,
    publishedVersion: publish ? 1 : null,
    publishedAt: publish ? term.publishedAt : null,
    publications: publish ? [{
      version: 1, publisherKey: teacherKey, createdAt: term.publishedAt,
      activeStudentKeys: students, snapshotScores: draftScores,
    }] : [],
  };
});

module.exports = { extraUsers, extraClasses, studentProfile };
