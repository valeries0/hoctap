const catalog = require('./campusCatalog');
const { surnames, male, female, places } = require('./campusNames');
const { records, sample } = require('./campusRecords');

const foundations = [
  'Tin học ứng dụng', 'Tiếng Anh học thuật 1', 'Kỹ năng giao tiếp', 'Toán ứng dụng',
  'Thống kê cơ bản', 'Tiếng Anh học thuật 2', 'Tư duy phản biện', 'Phương pháp nghiên cứu',
];
const terms = [
  ['2024-09-09', '2024-12-28'], ['2025-02-10', '2025-05-31'],
  ['2025-09-08', '2025-12-27'], ['2026-01-12', '2026-05-15'],
  ['2026-09-07', '2027-01-15'], ['2027-02-01', '2027-05-30'],
];
const sequence = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const stamp = (day, offset) => new Date(Date.parse(day) + offset * 86400000 + 3600000).toISOString();

function person(key, group, year, major) {
  const student = key.startsWith('SV');
  const n = Number(key.slice(2)) + (student ? 0 : 500);
  const names = n % 2 ? male : female;
  const family = surnames[(n * 17 + Math.floor(n / 110)) % surnames.length];
  const fullName = family + ' ' + names[(n * 13) % names.length];
  const [province, district, ward] = places[Math.floor(sample(key) * places.length)];
  const born = student ? year - 18 - (n % 13 === 0 ? 1 : 0) : 1969 + n % 29;
  const address = student ? `Phòng ${101 + n % 205}, Ký túc xá ${group + 1}` : `Căn ${n}, Khu nhà giáo viên mẫu`;
  return {
    key, fullName, role: student ? 'STUDENT' : 'TEACHER', slug: key.toLowerCase(),
    phone: '000' + String(n).padStart(7, '0'), createdAt: (student ? year : 2023) + '-08-01T08:00:00Z',
    profile: {
      gender: n % 2 ? 'Nam' : 'Nữ',
      birthDate: new Date(Date.UTC(born, n % 12, 1 + n % 28)).toISOString().slice(0, 10),
      nationality: 'Việt Nam', ethnicity: ['Tày', 'Mường', 'Hoa', 'Thái'][n % 27] ?? 'Kinh',
      religion: 'Không', birthType: 'Trong nước', birthProvince: province,
      hometownProvince: province, hometownDistrict: district, hometownWard: ward,
      permanentProvince: province, permanentDistrict: district, permanentWard: ward, permanentAddress: address,
      specialization: major.specialization,
      ...(student && { program: major.name + ' khóa ' + year, studyStatus: 'Đang học' }),
    },
  };
}

function campus(prefix, idOf, org) {
  const users = [];
  const classes = [];
  const unit = (type, code, name) => ({ id: idOf(type, code), code: prefix + '_' + code, name });
  function teach(key, name, term, slot, group, students, teacherKey, departmentId) {
    const [startsOn, endsOn] = terms[term];
    const completed = term < 4;
    const current = term === 4;
    const weekday = 1 + (group + slot + term) % 6;
    const startMinute = [420, 570, 780, 930][(slot + group) % 4];
    const index = classes.length;
    const enrolled = term === 5 ? students.filter((_, i) => (i + slot * 6) % 24 < 12 + index % 12) : students;
    const history = records({ students: enrolled, index, startsOn, weekday, completed, current });
    const publishedAt = completed ? stamp(endsOn, 4) : null;
    const readAtByStudent = Object.fromEntries(enrolled.filter(sv => term < 3 || sample(sv + key) < 0.85)
      .map(sv => [sv, stamp(endsOn, 5 + index % 7)]));
    const year = 2024 + Math.floor(term / 2);
    org.courses.set(key, departmentId);
    classes.push({
      key, name, teacherKey, startsOn, endsOn, ...history,
      academicYear: year + '-' + (year + 1), semester: 'HK' + (term % 2 + 1),
      capacity: [30, 35, 24, 40][slot], isOpen: term === 5,
      slots: [{ weekday, startMinute, endMinute: startMinute + 135 }],
      createdAt: term === 5 ? '2026-11-01T08:00:00Z' : stamp(startsOn, -20),
      enrollments: enrolled.map((studentKey, i) => ({
        studentKey, joinedAt: term === 5 ? stamp('2026-11-15', i) : stamp(startsOn, -14 + i % 12),
      })),
      gradeVersion: term === 5 ? 0 : 1, gradedAt: completed ? stamp(endsOn, 2) : current ? '2026-12-10T08:00:00Z' : null,
      publishedAt, publishedVersion: completed ? 1 : null,
      publications: completed ? [{
        version: 1, publisherKey: teacherKey, createdAt: publishedAt,
        activeStudentKeys: enrolled, snapshotScores: history.draftScores, readAtByStudent,
      }] : [],
    });
  }

  catalog.forEach((faculty, f) => {
    const row = unit('faculty', faculty.code, faculty.name);
    org.faculties.push(row);
    faculty.majors.forEach((major, m) => {
      const group = f * 2 + m;
      const code = faculty.code + (m + 1);
      const year = 2024 + group % 3;
      const branch = { ...unit('major', 'N' + code, major.name), facultyId: row.id, totalCredits: 124 + group % 5 * 4 };
      const department = { ...unit('department', 'B' + code, major.department), facultyId: row.id };
      org.majors.push(branch);
      org.departments.push(department);
      const teachers = sequence(8, i => 'GV' + (9 + group * 8 + i));
      for (const key of teachers) {
        users.push({ ...person(key, group, year, major), assignment: { facultyId: row.id } });
        org.memberships.push({ teacherId: idOf('user', key), departmentId: department.id });
      }
      const cohort = 'D' + (year - 2000);
      const roomCode = cohort + code + '01';
      const room = {
        id: idOf('homeroom', roomCode), code: prefix + '_' + roomCode, cohort,
        majorId: branch.id, advisorId: idOf('user', teachers[0]),
      };
      org.homerooms.push(room);
      const students = sequence(24, i => 'SV' + (73 + group * 24 + i));
      for (const key of students) {
        users.push({ ...person(key, group, year, major), assignment: { majorId: branch.id, homeroomId: room.id } });
      }
      const subjects = year === 2024 ? [...foundations, ...major.subjects] : major.subjects;
      for (let term = 2 * (year - 2024); term < terms.length; term++) {
        for (let slot = 0; slot < 4; slot++) {
          const number = (term - 2 * (year - 2024)) * 4 + slot;
          teach(code + (101 + number), subjects[number], term, slot, group, students, teachers[number % 8], department.id);
        }
      }
    });
  });
  // Nhập lại kết quả kỳ đầu cho ba lớp D25 của bộ demo trước.
  ['PM', 'DL', 'MM'].forEach((code, i) => {
    const students = sequence(24, n => 'SV' + (i * 24 + 1 + n));
    const teacher = ['GV1', 'GV2', 'GV8'][i];
    const department = org.memberships.find(link => link.teacherId === idOf('user', teacher));
    foundations.slice(0, 4).forEach((name, slot) =>
      teach('DC' + code + (slot + 1), name, 2, slot, i, students, teacher, department.departmentId));
  });
  return { users, classes };
}

module.exports = { campus };

// Chỉ khởi tạo lịch sử tài chính cho các sinh viên mới của phần mở rộng.
function paymentHistory(dataset, students, enrollments, rate) {
  const eligible = new Set(students.filter(u => Number(u.code.split('_').pop().slice(2)) > 72).map(u => u.id));
  const courses = new Map(dataset.classes.map(c => [c.id, c]));
  const payments = new Map();
  for (const enrollment of enrollments) {
    const { studentId, classId, withdrawnAt } = enrollment;
    if (!eligible.has(studentId) || withdrawnAt) continue;
    const { academicYear, semester, credits, startsOn } = courses.get(classId);
    const key = [studentId, academicYear, semester].join('/');
    const cutoff = startsOn.getUTCFullYear() < 2026 ? 1 : semester === 'HK2' ? 0.93 : 0.72;
    if (startsOn.getUTCFullYear() > 2026 || sample(key) >= cutoff) continue;
    if (!payments.has(key)) {
      const createdAt = new Date(startsOn.getTime() + (1 + Math.floor(sample(key) * 24)) * 86400000 + 7200000);
      payments.set(key, {
        id: dataset.paymentId(key), studentId, academicYear, semester, rate, amount: 0, status: 'PAID',
        createdAt, finishedAt: new Date(createdAt.getTime() + 60000),
      });
    }
    const payment = payments.get(key);
    payment.amount += credits * rate;
    enrollment.paymentId = payment.id;
  }
  return [...payments.values()];
}

module.exports.paymentHistory = paymentHistory;
