import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import LearningPanel from '../components/LearningPanel';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, RefreshCw, School, Search, UsersRound } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { get } from '../lib/api';
import { cn } from '../lib/cn';
import Button from '../components/ui/Button';
import Feedback from '../components/ui/Feedback';

function Member({ person, self = false }) {
  const parts = person.fullName.trim().split(/\s+/);
  const initials = parts.slice(-2).map(part => part[0]).join('').toLocaleUpperCase('vi');
  return (
    <div className='flex min-w-0 items-center gap-3'>
      <span className='grid size-10 shrink-0 place-items-center rounded-full bg-brand/10 text-sm font-semibold text-brand' aria-hidden='true'>
        {initials}
      </span>
      <div className='min-w-0 text-sm [overflow-wrap:anywhere]'>
        <p className='font-semibold'>{person.fullName} {self && <span className='text-xs text-brand'>(Bạn)</span>}</p>
        <p className='mt-0.5 text-xs text-fg-2'>{person.code}</p>
      </div>
    </div>
  );
}

function Roster({ room, user }) {
  const [query, setQuery] = useState('');
  const search = query.trim().toLocaleLowerCase('vi');
  const students = room.students.filter(student =>
    [student.code, student.fullName].some(value => value.toLocaleLowerCase('vi').includes(search))
  );
  const info = [
    ['Khóa sinh viên', room.cohort],
    ['Vai trò trong lớp', { STUDENT: 'Thành viên', TEACHER: 'Cố vấn học tập', ADMIN: 'Quản trị viên' }[user.role]],
    ['Ngành đào tạo', room.major.name],
    ['Khoa phụ trách', room.faculty.name],
  ];

  return (
    <>
      <div className='grid min-w-0 gap-panel lg:grid-cols-4'>
        <section className='min-w-0 rounded-card border border-line bg-raised p-4 shadow-card lg:col-span-3'>
          <h2 className='flex items-center gap-2 text-lg [overflow-wrap:anywhere]'>
            <School aria-hidden='true' size={20} className='shrink-0 text-brand' />{room.code}
          </h2>
          <dl className='mt-3 grid gap-3 text-sm sm:grid-cols-2'>
            {info.map(([label, value]) => (
              <div key={label} className='min-w-0'>
                <dt className='text-xs text-fg-2'>{label}</dt>
                <dd className='mt-1 font-medium [overflow-wrap:anywhere]'>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className='min-w-0 overflow-hidden rounded-card border border-line bg-raised shadow-card'>
          <h2 className='flex items-center gap-2 border-b border-line bg-hover px-4 py-3 text-base text-brand'>
            <GraduationCap aria-hidden='true' size={20} />Cố vấn học tập
          </h2>
          <div className='p-4'><Member person={room.advisor} self={room.advisor.id === user.id} /></div>
        </section>
      </div>
      <section aria-labelledby='roster-title' className='min-w-0 space-y-3 pt-2'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h2 id='roster-title' className='flex items-center gap-2 text-base'>
            <UsersRound size={19} className='text-brand' aria-hidden='true' />
            Danh sách sinh viên
            <span aria-live='polite' className='rounded bg-brand/10 px-2 text-sm text-brand tabular-nums'>
              {search && students.length + '/'}{room.students.length}
            </span>
          </h2>
          <label className='relative w-full sm:w-72'>
            <Search size={17} className='absolute left-3 top-3.5 text-fg-2' aria-hidden='true' />
            <input type='search' value={query} onChange={event => setQuery(event.target.value)}
              placeholder='Tìm theo mã, họ tên…' aria-label='Tìm sinh viên'
              className='min-h-11 w-full rounded-input border border-line-2 bg-raised pl-9 pr-2 text-sm' />
          </label>
        </div>
        {students.length ? (
          <ul className='grid gap-2 sm:grid-cols-2 xl:grid-cols-4'>
            {students.map(student => (
              <li key={student.id} className={cn('min-w-0 rounded-card border border-line bg-raised p-3 shadow-card',
                student.id === user.id && 'border-brand bg-hover')}>
                <Member person={student} self={student.id === user.id} />
              </li>
            ))}
          </ul>
        ) : (
          <Feedback empty={search ? 'Không tìm thấy sinh viên phù hợp.' : 'Chưa có sinh viên trong lớp.'}
            emptyAction={search && <Button onClick={() => setQuery('')}>Xóa tìm kiếm</Button>} />
        )}
      </section>
    </>
  );
}

export default function HomeroomPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const selection = params.get('room');
  const announcements = params.get('tab') === 'announcements';
  const query = useQuery({
    queryKey: [user.id, 'homerooms'],
    queryFn: () => get('/homerooms'),
    refetchOnMount: 'always',
  });
  const rooms = query.data?.items || [];
  const room = rooms.find(item => item.id === selection) || rooms[0];
  const emptyText = {
    STUDENT: 'Bạn chưa được xếp lớp hành chính.',
    TEACHER: 'Bạn chưa được phân công làm cố vấn học tập.',
    ADMIN: 'Chưa có lớp hành chính.',
  };
  return (
    <div className='min-w-0 space-y-panel'>
      <header className='flex flex-wrap items-center justify-between gap-2'>
        <h1>Lớp hành chính</h1>
        <div className='flex min-w-0 max-w-full flex-wrap items-center gap-2'>
          {rooms.length > 1 && (
            <select aria-label='Chọn lớp hành chính' value={room.id} onChange={event => setParams({ room: event.target.value, tab: announcements ? 'announcements' : 'roster' })}
              className='min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-raised px-3 text-sm sm:w-72'>
              {rooms.map(item => <option key={item.id} value={item.id}>{item.code} · {item.cohort}</option>)}
            </select>
          )}
          {user.role === 'ADMIN' && <Button variant='brand' to='/quan-tri/to-chuc'>Tổ chức đào tạo</Button>}
          <Button icon={RefreshCw} variant='outline' onClick={() => query.refetch()} loading={query.isFetching}>Làm mới</Button>
        </div>
      </header>
      <Feedback loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} empty={!room && emptyText[user.role]}>
        {room && (
          <>
            <div className='flex flex-wrap gap-2'>
              <Button variant={!announcements ? 'brand' : 'outline'} aria-pressed={!announcements}
                onClick={() => setParams({ room: room.id })}>Thông tin lớp</Button>
              <Button variant={announcements ? 'brand' : 'outline'} aria-pressed={announcements}
                onClick={() => setParams({ room: room.id, tab: 'announcements' })}>Thông báo lớp</Button>
            </div>
            {announcements
              ? <LearningPanel key={room.id} roomId={room.id} contextName={room.code} />
              : <Roster key={room.id} room={room} user={user} />}
          </>
        )}
      </Feedback>
    </div>
  );
}
