const { z } = require('zod');

const codeSchema = z.string().trim()
  .regex(/^[A-Za-z0-9_-]{3,32}$/, 'Mã số phải gồm 3–32 chữ cái không dấu, chữ số, dấu gạch ngang hoặc gạch dưới.')
  .toUpperCase();

const emailSchema = z.string().trim().max(254, 'Email không được vượt quá 254 ký tự.')
  .toLowerCase().pipe(z.email({ error: 'Email không hợp lệ.' }));

const fullNameSchema = z.string().trim()
  .min(2, 'Họ tên phải có ít nhất 2 ký tự.')
  .max(100, 'Họ tên không được vượt quá 100 ký tự.');

const phoneSchema = z.string().trim()
  .regex(/^[0-9 +()-]{8,20}$/, 'Số điện thoại phải gồm 8–20 ký tự, chỉ dùng chữ số, khoảng trắng, dấu cộng, gạch ngang và dấu ngoặc.')
  .refine((value) => value.replace(/\D/g, '').length >= 8, 'Số điện thoại phải có ít nhất 8 chữ số.')
  .nullable();

const credentialSchema = z.string().min(1, 'Vui lòng nhập mật khẩu.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Mật khẩu không được vượt quá 72 byte UTF-8.');

const passwordSchema = credentialSchema.refine(
  (value) => Array.from(value).length >= 8,
  'Mật khẩu phải có ít nhất 8 ký tự.',
);

const roleSchema = z.enum(['STUDENT', 'TEACHER', 'ADMIN'], { error: 'Vai trò không hợp lệ.' });

const accountSchema = z.strictObject({
  code: codeSchema,
  email: emailSchema,
  fullName: fullNameSchema,
  password: passwordSchema,
});

const registerSchema = accountSchema.extend({ majorId: z.uuid('Hãy chọn ngành đào tạo.') });

const loginSchema = z.strictObject({
  identifier: z.string().trim()
    .min(1, 'Vui lòng nhập mã số hoặc email.')
    .max(254, 'Mã số hoặc email không được vượt quá 254 ký tự.'),
  password: credentialSchema,
});

const updateMeSchema = z.strictObject({
  fullName: fullNameSchema.optional(),
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
}).refine((input) => Object.values(input).some((value) => value !== undefined), 'Cần cung cấp ít nhất một trường để cập nhật hồ sơ.');

const profileText = z.string().trim().min(1).max(120);
const profileFields = {
  gender: z.enum(['Nam', 'Nữ', 'Khác']),
  birthDate: z.iso.date(),
  nationality: profileText,
  ethnicity: profileText,
  religion: profileText,
  identityNumber: z.string().trim().regex(/^[0-9]{12}$/, 'Số định danh phải có 12 chữ số.'),
  identityIssuedOn: z.iso.date(),
  identityIssuedBy: z.string().trim().min(1).max(250),
  passportNumber: z.string().trim().regex(/^[a-zA-Z0-9]{5,20}$/, 'Số hộ chiếu gồm 5–20 chữ cái không dấu và chữ số.'),
  birthType: z.enum(['Trong nước', 'Nước ngoài']),
  birthProvince: profileText,
  hometownProvince: profileText,
  hometownDistrict: profileText,
  hometownWard: profileText,
  postalCode: z.string().trim().regex(/^[a-zA-Z0-9 -]{3,12}$/, 'Mã bưu chính không hợp lệ.'),
  permanentProvince: profileText,
  permanentDistrict: profileText,
  permanentWard: profileText,
  permanentAddress: z.string().trim().min(1).max(300),
  program: z.string().trim().min(1).max(250),
  specialization: profileText,
  studyStatus: profileText,
};

const profileSchema = z.strictObject(profileFields).partial();
const updateProfileSchema = z.strictObject(Object.fromEntries(
  Object.entries(profileFields).map(([key, field]) => [key, field.nullish()]),
)).refine((input) => Object.keys(input).length > 0, 'Cần cung cấp ít nhất một trường hồ sơ.');

const changePasswordSchema = z.strictObject({
  currentPassword: credentialSchema,
  newPassword: passwordSchema,
});

const createUserSchema = accountSchema.extend({
  facultyId: z.uuid().optional(),
  role: roleSchema.extract(['TEACHER', 'ADMIN'], { error: 'Chỉ được tạo tài khoản giảng viên hoặc quản trị viên.' }),
});

const updateUserSchema = z.union([
  z.strictObject({ approval: z.enum(['APPROVED', 'REJECTED']) }),
  z.strictObject({
    facultyId: z.uuid().optional(),
    majorId: z.uuid().optional(),
    role: roleSchema.optional(),
    locked: z.boolean().optional(),
  }).refine((input) => input.role !== undefined || input.locked !== undefined, 'Cần cung cấp vai trò hoặc trạng thái khóa để cập nhật.'),
]);

const listUsersQuerySchema = z.strictObject({
  approval: z.enum(['APPROVED', 'PENDING', 'REJECTED']).optional(),
  q: z.string().trim().max(100, 'Từ khóa không được vượt quá 100 ký tự.').optional(),
  role: roleSchema.optional(),
  locked: z.enum(['true', 'false'], { error: 'Trạng thái khóa phải là true hoặc false.' })
    .transform((value) => value === 'true').optional(),
});

module.exports = {
  codeSchema,
  emailSchema,
  fullNameSchema,
  phoneSchema,
  passwordSchema,
  roleSchema,
  registerSchema,
  loginSchema,
  updateMeSchema,
  profileSchema,
  updateProfileSchema,
  changePasswordSchema,
  createUserSchema,
  updateUserSchema,
  listUsersQuerySchema,
};
