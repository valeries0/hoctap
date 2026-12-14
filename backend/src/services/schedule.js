const { HttpError } = require('../utils/http');

const DAY = 86400000;

function invalid(message) {
  throw new HttpError(400, message, 'VALIDATION');
}

function dateValue(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalid('Ngày học phải có dạng YYYY-MM-DD.');
  }
  const time = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(time) || dateString(time) !== value) {
    invalid('Ngày học không hợp lệ.');
  }
  return time;
}

function dateString(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function weekdayOf(time) {
  return new Date(time).getUTCDay() || 7;
}

function occursBetween(weekday, first, last) {
  const offset = (weekday - weekdayOf(first) + 7) % 7;
  return first + offset * DAY <= last;
}

function minutes(value, allowMidnight) {
  if (allowMidnight && value === '24:00') return 1440;
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    invalid('Giờ học phải có dạng HH:mm. Chỉ giờ kết thúc được phép là 24:00.');
  }
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}

function clock(value) {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function numericSlot(slot) {
  return {
    weekday: slot.weekday,
    startMinute: slot.startMinute ?? minutes(slot.start, false),
    endMinute: slot.endMinute ?? minutes(slot.end, true),
  };
}

function slotDto(slot) {
  const { weekday, startMinute, endMinute } = numericSlot(slot);
  return { weekday, start: clock(startMinute), end: clock(endMinute) };
}

function compareSlots(a, b) {
  return a.weekday - b.weekday || a.startMinute - b.startMinute || a.endMinute - b.endMinute;
}

function validateSchedule({ startsOn, endsOn, slots }) {
  const first = dateValue(startsOn);
  const last = dateValue(endsOn);
  if (!Number.isFinite(first) || !Number.isFinite(last) || first > last) {
    invalid('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  }
  if (!Array.isArray(slots) || slots.length < 1 || slots.length > 50) {
    invalid('Lớp học phần phải có từ 1 đến 50 ca học.');
  }
  const rows = slots.map((slot) => {
    const { weekday, startMinute, endMinute } = numericSlot(slot);
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
      invalid('Thứ trong tuần phải là số nguyên từ 1 đến 7.');
    }
    if (!Number.isInteger(startMinute) || !Number.isInteger(endMinute) ||
        startMinute < 0 || endMinute > 1440 || startMinute >= endMinute) {
      invalid('Giờ bắt đầu phải trước giờ kết thúc trong cùng ngày.');
    }
    if (!occursBetween(weekday, first, last)) {
      invalid('Có ca học không xuất hiện trong khoảng ngày của lớp.');
    }
    return { weekday, startMinute, endMinute };
  }).sort(compareSlots);
  for (let i = 1; i < rows.length; i += 1) {
    const previous = rows[i - 1];
    const current = rows[i];
    if (previous.weekday === current.weekday && previous.endMinute > current.startMinute) {
      invalid('Các ca học trong cùng lớp không được trùng giờ.');
    }
  }
  return { startsOn: new Date(first), endsOn: new Date(last), slots: rows };
}

// Khoảng ngày gồm cả hai đầu, khoảng giờ không gồm phút kết thúc.
function overlapSlot(a, b) {
  const first = Math.max(dateValue(a.startsOn), dateValue(b.startsOn));
  const last = Math.min(dateValue(a.endsOn), dateValue(b.endsOn));
  if (first > last) return null;
  const left = a.slots.map(numericSlot).sort(compareSlots);
  const right = b.slots.map(numericSlot).sort(compareSlots);
  for (const x of left) {
    if (!occursBetween(x.weekday, first, last)) continue;
    for (const y of right) {
      if (x.weekday !== y.weekday) continue;
      const startMinute = Math.max(x.startMinute, y.startMinute);
      const endMinute = Math.min(x.endMinute, y.endMinute);
      if (startMinute < endMinute) {
        return slotDto({ weekday: x.weekday, startMinute, endMinute });
      }
    }
  }
  return null;
}

function overlaps(a, b) {
  return overlapSlot(a, b) !== null;
}

function buildWeek(classes, weekStart) {
  const monday = dateValue(weekStart);
  if (weekdayOf(monday) !== 1) invalid('Ngày bắt đầu tuần phải là thứ hai.');
  const items = [];
  for (const course of classes) {
    const first = dateValue(course.startsOn);
    const last = dateValue(course.endsOn);
    for (const slot of course.slots) {
      const time = monday + (slot.weekday - 1) * DAY;
      if (time < first || time > last) continue;
      items.push({
        classId: course.id,
        code: course.code,
        name: course.name,
        academicYear: course.academicYear,
        semester: course.semester,
        date: dateString(time),
        ...slotDto(slot),
      });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) ||
    a.start.localeCompare(b.start) || a.code.localeCompare(b.code));
}

module.exports = { overlaps, overlapSlot, buildWeek, validateSchedule, slotDto, dateString };
