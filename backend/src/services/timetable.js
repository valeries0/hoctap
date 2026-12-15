const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireUser } = require('./permissions');
const { buildWeek, dateString } = require('./schedule');

const DAY = 86400000;
const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const timetableClassSelect = {
  id: true,
  code: true,
  name: true,
  academicYear: true,
  semester: true,
  startsOn: true,
  endsOn: true,
  slots: {
    select: { weekday: true, startMinute: true, endMinute: true },
    orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
  },
};

function invalid(message) {
  throw new HttpError(400, message, 'VALIDATION');
}

function fold(value) {
  return value.trim().normalize('NFC').toLocaleLowerCase('vi');
}

function vietnamToday(now = new Date()) {
  const parts = VN_DATE_FORMATTER.formatToParts(now);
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

function mondayOf(dateStr) {
  const time = Date.parse(`${dateStr}T00:00:00.000Z`);
  const weekday = new Date(time).getUTCDay() || 7;
  return dateString(time - (weekday - 1) * DAY);
}

function parseTermFilter(query = {}) {
  let academicYear;
  if (query.academicYear !== undefined) {
    if (typeof query.academicYear !== 'string') {
      invalid('Năm học phải là chuỗi dạng YYYY-YYYY.');
    }
    academicYear = query.academicYear.trim();
    const match = /^(\d{4})-(\d{4})$/.exec(academicYear);
    if (!match || Number(match[2]) !== Number(match[1]) + 1) {
      invalid('Năm học phải gồm hai năm liên tiếp, ví dụ 2025-2026.');
    }
  }

  let semester;
  if (query.semester !== undefined) {
    if (typeof query.semester !== 'string') {
      invalid('Học kỳ phải là chuỗi.');
    }
    const normalized = query.semester.trim().normalize('NFC');
    if (normalized.length < 1 || normalized.length > 30) {
      invalid('Học kỳ phải có từ 1 đến 30 ký tự.');
    }
    semester = fold(normalized);
  }

  return { academicYear, semester };
}

function collectTerms(records) {
  const terms = new Map();
  for (const record of records) {
    const term = { academicYear: record.academicYear, semester: record.semester };
    const key = `${term.academicYear}/${fold(term.semester)}`;
    if (!terms.has(key)) terms.set(key, term);
  }
  return [...terms.values()];
}

function filterByTerm(records, { academicYear, semester }) {
  return records.filter((record) => {
    if (academicYear && record.academicYear !== academicYear) return false;
    if (semester && fold(record.semester) !== semester) return false;
    return true;
  });
}

function getTimetable(actor, query = {}) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    const user = await requireUser(tx, actor, ['STUDENT', 'TEACHER']);

    const filter = parseTermFilter(query);
    let weekStart;
    if (query.weekStart === undefined) {
      weekStart = mondayOf(vietnamToday());
    } else {
      if (typeof query.weekStart !== 'string') {
        invalid('Ngày bắt đầu tuần phải có dạng YYYY-MM-DD.');
      }
      weekStart = query.weekStart.trim();
    }

    const where = user.role === 'TEACHER'
      ? { teacherId: user.id }
      : { enrollments: { some: { studentId: user.id, withdrawnAt: null } } };

    const records = await tx.courseClass.findMany({
      where,
      select: timetableClassSelect,
      orderBy: { code: 'asc' },
    });

    const terms = collectTerms(records).map(term => {
      const classes = filterByTerm(records, { ...term, semester: fold(term.semester) });
      return {
        ...term,
        startsOn: dateString(Math.min(...classes.map(c => c.startsOn.getTime()))),
        endsOn: dateString(Math.max(...classes.map(c => c.endsOn.getTime()))),
      };
    });
    const filtered = filterByTerm(records, filter);
    const items = buildWeek(filtered, weekStart);

    return { weekStart, terms, items };
  });
}

module.exports = {
  getTimetable,
  vietnamToday,
  mondayOf,
  parseTermFilter,
  collectTerms,
  filterByTerm,
  fold,
};
