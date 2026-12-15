import { useQuery } from '@tanstack/react-query';
import { get } from '../lib/api';
import { FormField } from './ui/Feedback';

const fields = {
  STUDENT: ['majorId', 'Ngành đào tạo', 'majors'],
  TEACHER: ['facultyId', 'Khoa công tác', 'faculties'],
  COURSE: ['departmentId', 'Bộ môn phụ trách', 'departments'],
};

export default function AcademicSelect({ role, error }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['academic-catalog'], queryFn: () => get('/academic-catalog'),
    enabled: Boolean(fields[role]), refetchOnMount: 'always',
  });
  if (!fields[role]) return null;
  const [name, label, key] = fields[role];
  const options = data?.[key] || [];
  const required = role !== 'COURSE';
  const empty = isLoading ? 'Đang tải…' : required ? 'Chọn ' + label.toLowerCase() : 'Phân công sau';
  return (
    <FormField label={label} required={required}
      error={isError ? 'Không tải được danh mục đào tạo.' : error}
      hint={!isLoading && !options.length ? 'Liên hệ quản trị viên để bổ sung danh mục đào tạo.' : undefined}>
      <select key={name} name={name} required={required} defaultValue=''
        className='min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-raised px-3 py-2 text-sm'>
        <option value=''>{empty}</option>
        {options.map(option => (
          <option key={option.id} value={option.id}>
            {option.name}{option.facultyId && ' · ' + data.faculties.find(f => f.id === option.facultyId)?.name}
          </option>
        ))}
      </select>
    </FormField>
  );
}
