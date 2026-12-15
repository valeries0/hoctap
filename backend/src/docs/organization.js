const id = { type: 'string', format: 'uuid' };
const optionalId = { ...id, nullable: true };
const code = { type: 'string', pattern: '^[A-Za-z0-9._-]{1,40}$' };
const name = { type: 'string', minLength: 1, maxLength: 150 };
const cohort = { type: 'string', minLength: 1, maxLength: 40 };
const object = properties => ({ type: 'object', properties, required: Object.keys(properties) });
const list = items => ({ type: 'array', items });
const nullable = schema => ({ ...schema, nullable: true });
const faculty = object({ id, code, name });
const subunit = object({ id, code, name, facultyId: id });
const totalCredits = { type: 'integer', minimum: 1, default: 130 };
const major = object({ ...subunit.properties, totalCredits });
const roomFields = { code, cohort, majorId: id, advisorId: id };
const catalog = { faculties: list(faculty), majors: list(major), departments: list(subunit) };
const person = { $ref: '#/components/schemas/Person' };
const course = { id, code, name };
const schemas = {
  AcademicCatalog: object(catalog),
  CourseDepartment: object({ ...subunit.properties, faculty }),
  MyOrganization: object({
    faculty: nullable(faculty), major: nullable(object({ ...major.properties, faculty })),
    departments: list(subunit), homeroom: nullable(object({ id, code, cohort })),
  }),
  Organization: object({
    ...catalog, homerooms: list(object({ id, ...roomFields })),
    classes: list(object({ ...course, teacherId: id, departmentId: optionalId })),
    users: list(object({
      id, code, fullName: name, role: { type: 'string', enum: ['TEACHER', 'STUDENT'] },
      locked: { type: 'boolean' }, facultyId: optionalId, departmentIds: list(id),
      majorId: optionalId, homeroomId: optionalId,
    })),
  }),
  Homerooms: object({ items: list(object({
    id, code, cohort, major: faculty, faculty, advisor: person, students: list(person),
  })) }),
};
const json = schema => ({ 'application/json': { schema } });
function operation(summary, response, input, method = 'get', isPublic = false) {
  const errors = {};
  if (!isPublic) {
    for (const status of [400, 401, 403, 404, 409]) {
      errors[status] = { description: 'Dữ liệu, quyền hoặc phân công không hợp lệ.', content: json({ $ref: '#/components/schemas/Error' }) };
    }
  }
  return {
    tags: ['Tổ chức đào tạo'], summary, security: isPublic ? [] : [{ bearerAuth: [] }],
    ...(method === 'put' && { parameters: [{ $ref: '#/components/parameters/IdParam' }] }),
    ...(input && { requestBody: { required: true, content: json(input) } }),
    responses: {
      [method === 'post' ? 201 : 200]: { description: 'Thành công', content: json(response) }, ...errors,
    },
  };
}
const paths = {
  '/api/academic-catalog': { get: operation('Danh mục khoa, ngành và bộ môn', schemas.AcademicCatalog, null, 'get', true) },
  '/api/me/organization': { get: operation('Phân công của chính mình', schemas.MyOrganization) },
  '/api/homerooms': { get: operation('Lớp hành chính theo quyền thành viên, cố vấn hoặc quản trị', schemas.Homerooms) },
  '/api/organization': { get: operation('Cơ cấu và phân công (ADMIN)', schemas.Organization) },
};
for (const [path, label, input] of [
  ['faculties', 'khoa', { code, name }],
  ['departments', 'bộ môn', { code, name, facultyId: id }],

  ['homerooms', 'lớp hành chính', roomFields],
]) {
  paths['/api/organization/' + path] = { post: operation('Tạo ' + label + ' (ADMIN)', object({ id, ...input }), object(input), 'post') };
}
paths['/api/organization/majors'] = {
  post: operation('Tạo ngành (ADMIN)', major, {
    ...object({ code, name, facultyId: id, totalCredits }), required: ['code', 'name', 'facultyId'],
  }, 'post'),
};
for (const [path, label, input, response] of [
  ['users', 'Phân công giảng viên hoặc sinh viên', { oneOf: [
    object({ facultyId: id, departmentIds: { ...list(id), uniqueItems: true, description: 'Toàn bộ bộ môn giảng dạy, có thể khác khoa. Gửi mảng rỗng để gỡ hết.' } }), object({ majorId: id, homeroomId: optionalId }),
  ] }, person],
  ['majors', 'Cập nhật số tín chỉ chương trình (ADMIN)', object({ totalCredits }), major],
  ['classes', 'Gán bộ môn cho lớp học phần', object({ departmentId: id }), object(course)],
  ['homerooms', 'Sửa lớp hành chính', object(roomFields), object({ id, ...roomFields })],
]) {
  paths['/api/organization/' + path + '/{id}'] = { put: operation(label + ' (ADMIN)', response, input, 'put') };
}
module.exports = { schemas, paths };
