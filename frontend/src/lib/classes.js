import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api, { get } from './api';

const DAY_MS = 86_400_000;
const CODE_RE = /^[A-Za-z0-9._-]{1,32}$/;
const YEAR_RE = /^(\d{4})-(\d{4})$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const START_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const END_TIME_RE = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
const ENROLLMENT_RESOURCES = ['classes', 'class', 'roster', 'dashboard', 'timetable', 'results', 'notifications', '/materials', 'finance', 'progress', 'exams'];
const CLASS_RESOURCES = ['classes', 'class', 'roster', 'dashboard', 'timetable'];

export const MAX_SLOTS = 50;
export const MAX_SEARCH_LENGTH = 100;

export const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Thứ 2' },
  { value: 2, label: 'Thứ 3' },
  { value: 3, label: 'Thứ 4' },
  { value: 4, label: 'Thứ 5' },
  { value: 5, label: 'Thứ 6' },
  { value: 6, label: 'Thứ 7' },
  { value: 7, label: 'Chủ nhật' },
];

export function formatWeekday(weekday) {
  const found = WEEKDAY_OPTIONS.find(option => option.value === Number(weekday));
  return found ? found.label : `Thứ ${weekday}`;
}

export function formatDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatSlot(slot) {
  if (!slot) return '';
  return `${formatWeekday(slot.weekday)} ${slot.start}–${slot.end}`;
}

function parseUtcDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(time)) return null;
  if (new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time;
}

function weekdayOfUtc(time) {
  return new Date(time).getUTCDay() || 7;
}

function occursBetween(weekday, first, last) {
  const offset = (weekday - weekdayOfUtc(first) + 7) % 7;
  return first + offset * DAY_MS <= last;
}

function parseTimeMinutes(value, allowMidnight) {
  if (allowMidnight && value === '24:00') return 1440;
  if (!START_TIME_RE.test(value)) return null;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}

export function validateClassInput(draft) {
  const errors = {};
  const rawSlots = Array.isArray(draft?.slots) ? draft.slots : [];
  const slotErrors = rawSlots.map(() => ({}));

  const code = String(draft?.code ?? '').trim();
  if (!code) {
    errors.code = 'Vui lòng nhập mã lớp học phần.';
  } else if (!CODE_RE.test(code)) {
    errors.code = 'Mã lớp phải có từ 1 đến 32 ký tự chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.';
  }

  const name = String(draft?.name ?? '').trim();
  if (!name) {
    errors.name = 'Vui lòng nhập tên học phần.';
  } else if (name.length > 150) {
    errors.name = 'Tên học phần tối đa 150 ký tự.';
  }

  const semester = String(draft?.semester ?? '').trim().normalize('NFC');
  if (!semester) {
    errors.semester = 'Vui lòng nhập học kỳ.';
  } else if (semester.length > 30) {
    errors.semester = 'Học kỳ tối đa 30 ký tự.';
  }

  const academicYear = String(draft?.academicYear ?? '').trim();
  const yearMatch = YEAR_RE.exec(academicYear);
  if (!academicYear) {
    errors.academicYear = 'Vui lòng nhập năm học.';
  } else if (!yearMatch || Number(yearMatch[2]) !== Number(yearMatch[1]) + 1) {
    errors.academicYear = 'Năm học phải gồm hai năm liên tiếp, ví dụ 2025-2026.';
  }

  const startsOn = String(draft?.startsOn ?? '').trim();
  const endsOn = String(draft?.endsOn ?? '').trim();
  const firstTime = parseUtcDate(startsOn);
  const lastTime = parseUtcDate(endsOn);
  if (!startsOn) {
    errors.startsOn = 'Vui lòng chọn ngày bắt đầu.';
  } else if (firstTime === null) {
    errors.startsOn = 'Ngày bắt đầu không hợp lệ.';
  }
  if (!endsOn) {
    errors.endsOn = 'Vui lòng chọn ngày kết thúc.';
  } else if (lastTime === null) {
    errors.endsOn = 'Ngày kết thúc không hợp lệ.';
  } else if (firstTime !== null && firstTime > lastTime) {
    errors.endsOn = 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.';
  }

  const creditsRaw = String(draft?.credits ?? '').trim();
  const credits = Number(creditsRaw);
  if (!creditsRaw) {
    errors.credits = 'Vui lòng nhập số tín chỉ.';
  } else if (!/^\d+$/.test(creditsRaw) || credits < 1 || credits > 10000) {
    errors.credits = 'Số tín chỉ phải là số nguyên từ 1 đến 10000.';
  }

  const capacityRaw = String(draft?.capacity ?? '').trim();
  let capacity = null;
  if (!capacityRaw) {
    errors.capacity = 'Vui lòng nhập sĩ số tối đa.';
  } else if (!/^\d+$/.test(capacityRaw)) {
    errors.capacity = 'Sĩ số tối đa phải là số nguyên từ 1 đến 10000.';
  } else {
    const parsedCapacity = Number(capacityRaw);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1 || parsedCapacity > 10000) {
      errors.capacity = 'Sĩ số tối đa phải là số nguyên từ 1 đến 10000.';
    } else {
      capacity = parsedCapacity;
    }
  }

  const hasValidRange = firstTime !== null && lastTime !== null && firstTime <= lastTime;
  const parsedSlots = [];

  if (rawSlots.length < 1) {
    errors.slots = 'Lớp học phần phải có ít nhất 1 ca học.';
  } else if (rawSlots.length > MAX_SLOTS) {
    errors.slots = `Lớp học phần có tối đa ${MAX_SLOTS} ca học.`;
  } else {
    rawSlots.forEach((slot, index) => {
      const weekday = Number(slot?.weekday);
      const start = String(slot?.start ?? '').trim();
      const end = String(slot?.end ?? '').trim();
      let rowValid = true;

      if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
        slotErrors[index].weekday = 'Vui lòng chọn thứ hợp lệ.';
        rowValid = false;
      } else if (hasValidRange && !occursBetween(weekday, firstTime, lastTime)) {
        slotErrors[index].weekday = `${formatWeekday(weekday)} không xuất hiện trong khoảng ngày của lớp.`;
        rowValid = false;
      }

      const startMinute = parseTimeMinutes(start, false);
      if (!start) {
        slotErrors[index].start = 'Vui lòng nhập giờ bắt đầu.';
        rowValid = false;
      } else if (startMinute === null) {
        slotErrors[index].start = 'Dùng dạng HH:mm từ 00:00 đến 23:59.';
        rowValid = false;
      }

      const endMinute = END_TIME_RE.test(end) ? parseTimeMinutes(end, true) : null;
      if (!end) {
        slotErrors[index].end = 'Vui lòng nhập giờ kết thúc.';
        rowValid = false;
      } else if (endMinute === null) {
        slotErrors[index].end = 'Dùng dạng HH:mm, tối đa 24:00.';
        rowValid = false;
      } else if (startMinute !== null && startMinute >= endMinute) {
        slotErrors[index].end = 'Giờ kết thúc phải sau giờ bắt đầu.';
        rowValid = false;
      }

      if (rowValid) {
        parsedSlots.push({ index, weekday, start, end, startMinute, endMinute });
      }
    });

    const sortedSlots = [...parsedSlots].sort(
      (a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute || a.endMinute - b.endMinute
    );
    for (let i = 1; i < sortedSlots.length; i += 1) {
      const prev = sortedSlots[i - 1];
      const curr = sortedSlots[i];
      if (prev.weekday === curr.weekday && prev.endMinute > curr.startMinute) {
        const conflictMsg = `Trùng giờ với ca ${formatSlot(prev)}.`;
        slotErrors[curr.index].row = conflictMsg;
        if (!slotErrors[curr.index].start) {
          slotErrors[curr.index].start = conflictMsg;
        }
      }
    }
  }

  const hasSlotError = slotErrors.some(item => Object.keys(item).length > 0);
  const valid = Object.keys(errors).length === 0 && !hasSlotError;

  return {
    valid,
    errors,
    slotErrors,
    payload: valid
      ? {
          code: code.toUpperCase(),
          name,
          semester,
          academicYear,
          startsOn,
          endsOn,
          credits,
          capacity,
          slots: parsedSlots.map(({ weekday, start, end }) => ({ weekday, start, end })),
        }
      : null,
  };
}

export function buildClassParams({ q, academicYear, semester, isOpen, mine } = {}) {
  const params = {};
  const trimmedQ = String(q ?? '').trim();
  if (trimmedQ) params.q = trimmedQ.slice(0, MAX_SEARCH_LENGTH);
  const trimmedYear = String(academicYear ?? '').trim();
  if (trimmedYear && YEAR_RE.test(trimmedYear)) params.academicYear = trimmedYear;
  const trimmedSemester = String(semester ?? '').trim();
  if (trimmedSemester) params.semester = trimmedSemester;
  if (isOpen === 'true' || isOpen === 'false') params.isOpen = isOpen;
  if (mine === true || mine === 'true') params.mine = 'true';
  return params;
}

export function classesQueryKey(userId, filters = {}) {
  return [userId, 'classes', filters];
}

export function classQueryKey(userId, classId) {
  return [userId, 'class', classId];
}

export function rosterQueryKey(userId, classId) {
  return [userId, 'roster', classId];
}

export function fetchClasses(params = {}) {
  return get('/classes', buildClassParams(params));
}

export function fetchClass(classId) {
  return get(`/classes/${classId}`);
}

export function createClass(payload) {
  return api.post('/classes', payload).then(res => res.data);
}

export function setClassRegistration(classId, isOpen) {
  return api.put(`/classes/${classId}/registration`, { isOpen }).then(res => res.data);
}

export function enrollInClass(classId) {
  return api.post(`/classes/${classId}/enrollment`).then(res => res.data);
}

export function withdrawFromClass(classId) {
  return api.delete(`/classes/${classId}/enrollment`).then(res => res.data);
}

export function invalidateEnrollmentQueries(queryClient, userId) {
  if (!userId) return Promise.resolve();
  return Promise.all(
    ENROLLMENT_RESOURCES.map(resource =>
      queryClient.invalidateQueries({ queryKey: [userId, resource] })
    )
  );
}

export function invalidateClassQueries(queryClient, userId) {
  if (!userId) return Promise.resolve();
  return Promise.all(
    CLASS_RESOURCES.map(resource =>
      queryClient.invalidateQueries({ queryKey: [userId, resource] })
    )
  );
}

export function useClassesQuery(userId, filters = {}, options = {}) {
  const params = buildClassParams(filters);
  return useQuery({
    queryKey: classesQueryKey(userId, params),
    queryFn: () => fetchClasses(params),
    enabled: Boolean(userId) && (options.enabled ?? true),
    ...options,
  });
}

export function useCreateClassMutation(userId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createClass,
    onSuccess: () => invalidateClassQueries(queryClient, userId),
  });
}

export function useEnrollMutation(userId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: enrollInClass,
    onSuccess: () => invalidateEnrollmentQueries(queryClient, userId),
    onError: error => {
      if (error?.response?.status === 409) {
        void invalidateEnrollmentQueries(queryClient, userId);
      }
    },
  });
}

export function useWithdrawMutation(userId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: withdrawFromClass,
    onSuccess: () => invalidateEnrollmentQueries(queryClient, userId),
    onError: error => {
      if (error?.response?.status === 409) {
        void invalidateEnrollmentQueries(queryClient, userId);
      }
    },
  });
}
