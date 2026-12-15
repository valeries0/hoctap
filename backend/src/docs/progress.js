const id = { type: 'string', format: 'uuid' };
const text = { type: 'string' };
const count = { type: 'integer', minimum: 0 };
const nullable = schema => ({ ...schema, nullable: true });
const object = properties => ({ type: 'object', properties, required: Object.keys(properties) });
const student = {
  code: text, fullName: text, homeroom: nullable(text), faculty: nullable(text), major: nullable(text),
  completedCredits: count, totalCredits: nullable(count),
};
const schemas = {
  Advisee: object({ ...student, email: text, cohort: text }),
  Progress: object({
    ...student,
    courses: { type: 'array', items: object({
      id, code: text, name: text, semester: text, academicYear: text, credits: count,
      finalScore: nullable({ type: 'number' }), passed: nullable({ type: 'boolean' }),
    }) },
  }),
};
function read(summary, model, parameters = []) {
  const content = model ? { 'application/json': { schema: { $ref: '#/components/schemas/' + model } } }
    : { 'application/pdf': { schema: { type: 'string', format: 'binary' } } };
  return { get: {
    tags: ['Tiến trình học tập'], summary, parameters, security: [{ bearerAuth: [] }],
    responses: {
      200: { description: 'Thành công', content },
      400: { description: 'Tham số không hợp lệ' }, 401: { description: 'Chưa đăng nhập' },
      403: { description: 'Sai vai trò' }, 404: { description: 'Không có dữ liệu phù hợp trong phạm vi truy cập' },
    },
  } };
}
const paths = {
  '/api/progress': read('Lớp đã kết thúc và kết quả công bố của bản thân (STUDENT)', 'Progress'),
  '/api/progress/advisees/{id}': read('Tóm tắt sinh viên lớp mình cố vấn (TEACHER)', 'Advisee',
    [{ $ref: '#/components/parameters/IdParam' }]),
  '/api/progress/recognition': read('PDF kết quả đã công bố theo classId hoặc cặp academicYear và semester (STUDENT)',
    null, ['classId', 'academicYear', 'semester'].map(name => ({ name, in: 'query', schema: name === 'classId' ? id : text }))),
};
module.exports = { paths, schemas };
