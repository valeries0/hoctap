import { fold } from '../lib/search';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as Tabs from '@radix-ui/react-tabs';
import { BookOpen, Building2, CheckCircle2, GraduationCap, Library, RefreshCw, School, Search, UsersRound, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { get } from '../lib/api';
import Button from '../components/ui/Button';
import Feedback from '../components/ui/Feedback';
import OrganizationDialog from '../components/OrganizationDialog';

const tabs = [
  { kind: 'faculties', title: 'Khoa', icon: Building2 },
  { kind: 'majors', title: 'Ngành', icon: GraduationCap },
  { kind: 'departments', title: 'Bộ môn', icon: Library },
  { kind: 'homerooms', title: 'Lớp hành chính', icon: School },
  { kind: 'teachers', title: 'Giảng viên', icon: UserRound },
  { kind: 'students', title: 'Sinh viên', icon: UsersRound },
  { kind: 'classes', title: 'Lớp học phần', icon: BookOpen },
];

function byId(rows) {
  return new Map(rows.map(row => [row.id, row]));
}

function counts(rows, key) {
  const result = new Map();
  for (const row of rows) result.set(row[key], (result.get(row[key]) || 0) + 1);
  return id => result.get(id) || 0;
}

function buildLists(data) {
  const { faculties, majors, departments, users, homerooms, classes } = data;
  const teachers = users.filter(user => user.role === 'TEACHER');
  const students = users.filter(user => user.role === 'STUDENT');
  const faculty = byId(faculties);
  const major = byId(majors);
  const department = byId(departments);
  const room = byId(homerooms);
  const teacher = byId(teachers);
  const majorsIn = counts(majors, 'facultyId');
  const departmentsIn = counts(departments, 'facultyId');
  const teachersIn = counts(teachers, 'facultyId');
  const teachersOf = counts(teachers.flatMap(t => t.departmentIds.map(id => ({ id }))), 'id');
  const classesOf = counts(classes, 'departmentId');
  const studentsOf = counts(students, 'majorId');
  const roomsOf = counts(homerooms, 'majorId');
  const rosterSize = counts(students, 'homeroomId');

  function entry(record, facultyId, ...details) {
    const facultyName = faculty.get(facultyId)?.name;
    const summary = details.filter(Boolean).join(' · ');
    const name = record.name || record.fullName || 'Khóa ' + record.cohort;
    const search = fold([name, record.code, facultyName, summary].join(' '));
    return { record, facultyId, facultyName, name, summary, search };
  }

  return {
    faculties: faculties.map(f => entry(f, f.id, majorsIn(f.id) + ' ngành', departmentsIn(f.id) + ' bộ môn', teachersIn(f.id) + ' giảng viên')),
    majors: majors.map(m => entry(m, m.facultyId, m.totalCredits + ' tín chỉ', roomsOf(m.id) + ' lớp hành chính', studentsOf(m.id) + ' sinh viên')),
    departments: departments.map(d => entry(d, d.facultyId, teachersOf(d.id) + ' giảng viên', classesOf(d.id) + ' lớp học phần')),
    homerooms: homerooms.map(r => entry(r, major.get(r.majorId)?.facultyId, major.get(r.majorId)?.name,
      'Cố vấn ' + teacher.get(r.advisorId)?.fullName, rosterSize(r.id) + ' sinh viên')),
    teachers: teachers.map(t => entry(t, t.facultyId, t.departmentIds.map(id => department.get(id)?.name).join(', ') || 'Chưa có bộ môn')),
    students: students.map(s => entry(s, major.get(s.majorId)?.facultyId, major.get(s.majorId)?.name,
      room.get(s.homeroomId)?.code || 'Chưa có lớp hành chính')),
    classes: classes.map(c => entry(c, department.get(c.departmentId)?.facultyId,
      department.get(c.departmentId)?.name || 'Chưa có bộ môn', teacher.get(c.teacherId)?.fullName)),
  };
}

function OrganizationLists({ data, userId }) {
  const [kind, setKind] = useState('faculties');
  const [facultyId, setFacultyId] = useState('');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const lists = useMemo(() => buildLists(data), [data]);
  const { title } = tabs.find(tab => tab.kind === kind);
  const search = fold(query);
  const rows = lists[kind].filter(row => (!facultyId || row.facultyId === facultyId) && row.search.includes(search));
  const canCreate = ['faculties', 'majors', 'departments', 'homerooms'].includes(kind);
  const dialogProps = { data, kind, title, userId, initialFaculty: facultyId, onSaved: setNotice };

  return (
    <Tabs.Root value={kind} className='min-w-0 space-y-panel' onValueChange={next => {
      setKind(next);
      setQuery('');
      setNotice('');
    }}>
      <Tabs.List aria-label='Danh mục đào tạo' className='flex flex-wrap gap-1 rounded-card border border-line bg-raised p-1 shadow-card'>
        {tabs.map(({ title, kind, icon: Icon }) => (
          <Tabs.Trigger key={kind} value={kind}
            className='inline-flex min-h-11 items-center justify-center gap-2 rounded-button px-3 text-sm font-medium text-fg-2 hover:bg-hover data-[state=active]:bg-hover data-[state=active]:text-brand'>
            <Icon size={17} aria-hidden='true' />
            {title}
            <span className='rounded bg-canvas px-1.5 text-xs tabular-nums' aria-hidden='true'>{lists[kind].length}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      <Tabs.Content key={kind} value={kind} className='min-w-0 rounded-card border border-line bg-raised shadow-card'>
        <div className='grid items-center gap-2 border-b border-line p-3 md:grid-cols-4'>
          <h2 className='text-base'>{title} <span className='text-sm font-normal text-fg-2'>({rows.length})</span></h2>
          <label className='relative min-w-0'>
            <Search className='absolute left-3 top-3.5 text-fg-2' size={17} aria-hidden='true' />
            <input type='search' value={query} onChange={e => setQuery(e.target.value)}
              aria-label='Tìm theo mã hoặc tên' placeholder='Tìm mã hoặc tên…'
              className='min-h-11 w-full rounded-input border border-line-2 bg-canvas pl-9 pr-2 text-sm' />
          </label>
          <select aria-label='Lọc theo khoa' value={facultyId} onChange={e => setFacultyId(e.target.value)}
            className='min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-canvas px-2 text-sm'>
            <option value=''>Tất cả khoa</option>
            {data.faculties.map(f => <option value={f.id} key={f.id}>{f.name}</option>)}
          </select>
          {canCreate && <div className='md:justify-self-end'><OrganizationDialog {...dialogProps} /></div>}
        </div>
        {notice && (
          <p role='status' className='flex items-center gap-2 bg-success/10 px-4 py-2 text-sm text-success [overflow-wrap:anywhere]'>
            <CheckCircle2 size={16} aria-hidden='true' />{notice}
          </p>
        )}
        {!rows.length ? (
          <Feedback empty={search || facultyId ? 'Không tìm thấy kết quả phù hợp.' : 'Chưa có dữ liệu.'}
            emptyAction={(search || facultyId) ? <Button onClick={() => { setQuery(''); setFacultyId(''); }}>Xóa bộ lọc</Button> : null} />
        ) : (
          <ul className='divide-y divide-line'>
            {rows.map(({ record, name, facultyName, summary }) => (
              <li key={record.id} className='grid min-w-0 items-center gap-2 p-3 text-sm hover:bg-hover/40 md:grid-cols-4'>
                <div className='min-w-0 [overflow-wrap:anywhere]'>
                  <p className='text-xs font-semibold text-brand'>{record.code}</p>
                  <p className='font-semibold'>{name}</p>
                  {record.locked && <span className='text-xs text-danger'>Đã khóa</span>}
                </div>
                {kind !== 'faculties' && <p className='[overflow-wrap:anywhere]'>{facultyName || 'Chưa phân khoa'}</p>}
                <p className='text-fg-2 [overflow-wrap:anywhere] md:col-span-1'>{summary}</p>
                {(!canCreate || kind === 'homerooms' || kind === 'majors') && (
                  <div className='md:justify-self-end'><OrganizationDialog {...dialogProps} record={record} /></div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Tabs.Content>
    </Tabs.Root>
  );
}

export default function OrganizationPage() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: [user.id, 'organization'],
    queryFn: () => get('/organization'),
    refetchOnMount: 'always',
  });
  return (
    <div className='min-w-0 space-y-panel'>
      <header className='flex flex-wrap items-start justify-between gap-2'>
        <div>
          <h1>Tổ chức đào tạo</h1>
          <p className='mt-1 text-sm text-fg-2'>Quản lý khoa, ngành, bộ môn và lớp. Chọn giảng viên, sinh viên hoặc lớp học phần để phân công.</p>
        </div>
        <Button variant='outline' icon={RefreshCw} loading={query.isFetching} onClick={() => query.refetch()}>Làm mới</Button>
      </header>
      <Feedback loading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
        {query.data && <OrganizationLists data={query.data} userId={user.id} />}
      </Feedback>
    </div>
  );
}
