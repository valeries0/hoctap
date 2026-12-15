const { z } = require('zod');

const uuid = z.string().trim().pipe(z.uuid('Định danh phải là UUID hợp lệ.'));
const version = z.number().int().nonnegative();
const semester = z.string().trim().normalize('NFC').min(1).max(30);
const academicYear = z.string().trim().refine((value) => {
  const match = /^(\d{4})-(\d{4})$/.exec(value);
  return match !== null && Number(match[2]) === Number(match[1]) + 1;
}, 'Năm học phải gồm hai năm liên tiếp, ví dụ 2025-2026.');

const termQuery = z.strictObject({
  academicYear: academicYear.optional(),
  semester: semester.optional(),
});

const booleanQuery = z.enum(['true', 'false'], {
  error: 'Bộ lọc chỉ nhận giá trị true hoặc false.',
}).transform((value) => value === 'true');

const classQuery = termQuery.extend({
  q: z.string().trim().max(100).optional(),
  isOpen: booleanQuery.optional(),
  mine: booleanQuery.optional(),
});

const classParams = z.strictObject({ id: uuid });
const date = z.string().trim().pipe(z.iso.date('Ngày phải hợp lệ và có dạng YYYY-MM-DD.'));
const slotSchema = z.strictObject({
  weekday: z.number().int().min(1).max(7),
  start: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ bắt đầu phải có dạng HH:mm từ 00:00 đến 23:59.'),
  end: z.string().trim().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Giờ kết thúc phải có dạng HH:mm và không vượt quá 24:00.'),
}).refine((slot) => slot.start < slot.end, {
  path: ['end'],
  message: 'Giờ kết thúc phải sau giờ bắt đầu.',
});

const createClassSchema = z.strictObject({
  departmentId: uuid.optional(),
  code: z.string().trim().regex(/^[A-Za-z0-9._-]{1,32}$/, 'Mã lớp phải có từ 1 đến 32 ký tự chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.'),
  name: z.string().trim().min(1).max(150),
  semester,
  academicYear,
  startsOn: date,
  endsOn: date,
  credits: z.number({ error: 'Vui lòng nhập số tín chỉ.' }).int().min(1).max(10000),
  capacity: z.number().int().min(1).max(10000),
  slots: z.array(slotSchema).min(1).max(50),
}).refine((input) => input.startsOn <= input.endsOn, {
  path: ['endsOn'],
  message: 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.',
});

const registrationSchema = z.strictObject({
  isOpen: z.boolean(),
});

module.exports = {
  uuid,
  termQuery,
  version,
  classParams,
  classQuery,
  createClassSchema,
  registrationSchema,
};
