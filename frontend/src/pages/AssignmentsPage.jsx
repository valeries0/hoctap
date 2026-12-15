import { useEffect, useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import api, { errMsg, get } from '../lib/api';
import { cn } from '../lib/cn';
import Button from '../components/ui/Button';
import Feedback, { FormField } from '../components/ui/Feedback';

const MAX_SEARCH_LENGTH = 100;
const VALID_IS_OPEN = new Set(['true', 'false']);
const VALID_PUBLICATION_STATE = new Set(['UNPUBLISHED', 'PUBLISHED', 'CHANGED']);

const WEEKDAYS = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

const PUBLICATION_LABELS = {
  UNPUBLISHED: 'Chưa công bố',
  PUBLISHED: 'Đã công bố',
  CHANGED: 'Bản nháp mới chưa công bố',
};

const inputClass =
  'h-11 w-full rounded-input border border-line-2 bg-canvas px-3 text-sm text-fg placeholder:text-fg-2 focus:border-brand disabled:cursor-not-allowed disabled:opacity-60';

function parseFilters(searchParams) {
  const rawQ = (searchParams.get('q') || '').trim().slice(0, MAX_SEARCH_LENGTH);
  const academicYear = (searchParams.get('academicYear') || '').trim();
  const semester = (searchParams.get('semester') || '').trim();
  const rawIsOpen = searchParams.get('isOpen') || '';
  const rawPublicationState = searchParams.get('publicationState') || '';
  return {
    q: rawQ,
    academicYear,
    semester,
    isOpen: VALID_IS_OPEN.has(rawIsOpen) ? rawIsOpen : '',
    publicationState: VALID_PUBLICATION_STATE.has(rawPublicationState) ? rawPublicationState : '',
  };
}

function getErrorCode(error) {
  return error?.response?.data?.code || '';
}

function formatDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatSlot(slot) {
  if (!slot) return '';
  const day = WEEKDAYS[slot.weekday] || `Thứ ${slot.weekday}`;
  return `${day} ${slot.start}–${slot.end}`;
}

function OpenStatusBadge({ isOpen }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        isOpen
          ? 'border-success/40 bg-raised text-success'
          : 'border-line-2 bg-canvas text-fg-2'
      )}
    >
      {isOpen ? (
        <CheckCircle2 className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
      ) : (
        <Lock className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
      )}
      <span>{isOpen ? 'Đang mở' : 'Đã đóng'}</span>
    </span>
  );
}

function PublicationBadge({ state }) {
  if (!state) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        state === 'PUBLISHED'
          ? 'border-success/40 bg-raised text-success'
          : state === 'CHANGED'
            ? 'border-warning/40 bg-canvas text-warning-fg'
            : 'border-line bg-canvas text-fg-2'
      )}
    >
      {PUBLICATION_LABELS[state] || state}
    </span>
  );
}

export default function AssignmentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchId = useId();
  const yearId = useId();
  const semesterId = useId();
  const openId = useId();
  const pubId = useId();

  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const [qInput, setQInput] = useState(filters.q);
  const [statusMessage, setStatusMessage] = useState('');

  // Dialog phân công giảng viên
  const [assignTarget, setAssignTarget] = useState(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [assignError, setAssignError] = useState(null);

  useEffect(() => {
    setQInput(filters.q);
  }, [filters.q]);

  const hasFilters = Boolean(
    filters.q || filters.academicYear || filters.semester || filters.isOpen || filters.publicationState
  );

  // API GET /classes chỉ nhận q, semester, academicYear, isOpen (Zod strict).
  // Giữ publicationState trong queryKey để đổi bộ lọc này luôn làm mới dữ liệu lớp trước khi lọc.
  const apiParams = useMemo(() => {
    const params = {};
    if (filters.q) params.q = filters.q;
    if (filters.academicYear) params.academicYear = filters.academicYear;
    if (filters.semester) params.semester = filters.semester;
    if (filters.isOpen) params.isOpen = filters.isOpen;
    return params;
  }, [filters.q, filters.academicYear, filters.semester, filters.isOpen]);

  const classesQuery = useQuery({
    queryKey: [user?.id, 'classes', 'admin', filters],
    queryFn: () => get('/classes', apiParams),
    enabled: Boolean(user?.id),
  });

  const teachersQuery = useQuery({
    queryKey: [user?.id, 'users', { role: 'TEACHER', locked: 'false' }],
    queryFn: () => get('/admin/users', { role: 'TEACHER', locked: 'false' }),
    enabled: Boolean(user?.id),
  });

  const allItems = classesQuery.data?.items || [];
  const terms = classesQuery.data?.terms || [];
  const activeTeachers = teachersQuery.data?.items || [];

  const filteredItems = useMemo(() => {
    if (!filters.publicationState) return allItems;
    return allItems.filter(item => item.publicationState === filters.publicationState);
  }, [allItems, filters.publicationState]);

  const academicYears = useMemo(() => {
    const set = new Set(terms.map(t => t.academicYear).filter(Boolean));
    if (filters.academicYear) set.add(filters.academicYear);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [terms, filters.academicYear]);

  const semesters = useMemo(() => {
    const relevant = filters.academicYear
      ? terms.filter(t => t.academicYear === filters.academicYear)
      : terms;
    const set = new Set(relevant.map(t => t.semester).filter(Boolean));
    if (filters.semester) set.add(filters.semester);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [terms, filters.academicYear, filters.semester]);

  function updateFilterParam(key, value) {
    const next = new URLSearchParams(searchParams);
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (trimmed) {
      next.set(key, trimmed);
    } else {
      next.delete(key);
    }
    setSearchParams(next, { replace: true });
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    updateFilterParam('q', qInput.slice(0, MAX_SEARCH_LENGTH));
  }

  function handleClearFilters() {
    setQInput('');
    setSearchParams({}, { replace: true });
  }

  const assignMutation = useMutation({
    mutationFn: ({ classId, teacherId }) =>
      api.put(`/admin/classes/${classId}/teacher`, { teacherId }).then(res => res.data),
    onSuccess: async updated => {
      const classId = assignTarget?.id || updated.id;
      setAssignTarget(null);
      setSelectedTeacherId('');
      setAssignError(null);
      setStatusMessage(
        `Đã phân công giảng viên ${updated.teacher?.fullName || ''} (${updated.teacher?.code || ''}) phụ trách lớp ${updated.code}.`
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [user?.id, 'classes'] }),
        queryClient.invalidateQueries({ queryKey: [user?.id, 'class', classId] }),
        queryClient.invalidateQueries({ queryKey: [user?.id, 'dashboard'] }),
        queryClient.invalidateQueries({ queryKey: [user?.id, 'users'] }),
      ]);
    },
    onError: error => {
      const code = getErrorCode(error);
      setAssignError({
        code,
        message: errMsg(error),
      });
      if (code === 'INVALID_TEACHER') {
        void teachersQuery.refetch();
      } else if (code === 'NOT_FOUND') {
        void classesQuery.refetch();
        void teachersQuery.refetch();
      }
    },
  });

  function openAssignDialog(course) {
    setAssignTarget(course);
    setAssignError(null);
    const currentIsActive = activeTeachers.some(t => t.id === course.teacher?.id);
    if (currentIsActive) {
      setSelectedTeacherId(course.teacher.id);
    } else if (activeTeachers.length > 0) {
      setSelectedTeacherId(activeTeachers[0].id);
    } else {
      setSelectedTeacherId('');
    }
  }

  function closeAssignDialog() {
    if (assignMutation.isPending) return;
    setAssignTarget(null);
    setSelectedTeacherId('');
    setAssignError(null);
  }

  function handleAssignSubmit(event) {
    event.preventDefault();
    if (!assignTarget || assignMutation.isPending) return;
    if (!selectedTeacherId) {
      setAssignError({
        code: 'INVALID_TEACHER',
        message: 'Hãy chọn tài khoản giảng viên đang hoạt động để phụ trách lớp.',
      });
      return;
    }
    setAssignError(null);
    assignMutation.mutate({ classId: assignTarget.id, teacherId: selectedTeacherId });
  }

  return (
    <div className='w-full space-y-panel'>
      <header className='flex flex-wrap items-start justify-between gap-4'>
        <div className='min-w-0 space-y-1'>
          <h1 className='text-fg'>Phân công lớp học phần</h1>
          <p className='text-sm text-fg-2'>
            Tìm kiếm, lọc toàn bộ lớp học phần trong hệ thống và phân công giảng viên đang hoạt động phụ trách.
          </p>
        </div>
        <Button
          variant='outline'
          size='md'
          icon={RefreshCw}
          loading={classesQuery.isFetching || teachersQuery.isFetching}
          onClick={() => {
            void classesQuery.refetch();
            void teachersQuery.refetch();
          }}
        >
          Làm mới
        </Button>
      </header>

      {statusMessage ? (
        <div
          role='status'
          aria-live='polite'
          className='flex items-start justify-between gap-3 rounded-card border border-success/40 bg-raised px-4 py-3 text-sm text-fg shadow-[var(--shadow-card)]'
        >
          <div className='flex items-start gap-2.5'>
            <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0 text-success' strokeWidth={1.75} aria-hidden='true' />
            <span>{statusMessage}</span>
          </div>
          <Button
            variant='ghost'
            size='icon'
            icon={X}
            aria-label='Đóng thông báo'
            onClick={() => setStatusMessage('')}
          />
        </div>
      ) : null}

      <section
        aria-label='Bộ lọc lớp học phần'
        className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
      >
        <form onSubmit={handleSearchSubmit} className='grid gap-3 md:grid-cols-12 md:items-end'>
          <div className='space-y-1.5 md:col-span-4'>
            <label htmlFor={searchId} className='block text-sm font-medium text-fg'>
              Tìm kiếm
            </label>
            <div className='relative flex items-center'>
              <Search
                className='pointer-events-none absolute left-3 h-5 w-5 text-fg-2'
                strokeWidth={1.75}
                aria-hidden='true'
              />
              <input
                id={searchId}
                type='search'
                maxLength={MAX_SEARCH_LENGTH}
                value={qInput}
                onChange={event => setQInput(event.target.value)}
                placeholder='Mã lớp hoặc tên lớp…'
                className={cn(inputClass, 'pl-10')}
              />
            </div>
          </div>

          <div className='space-y-1.5 md:col-span-2'>
            <label htmlFor={yearId} className='block text-sm font-medium text-fg'>
              Năm học
            </label>
            <select
              id={yearId}
              value={filters.academicYear}
              onChange={event => updateFilterParam('academicYear', event.target.value)}
              className={inputClass}
            >
              <option value=''>Tất cả</option>
              {academicYears.map(year => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          <div className='space-y-1.5 md:col-span-2'>
            <label htmlFor={semesterId} className='block text-sm font-medium text-fg'>
              Học kỳ
            </label>
            <select
              id={semesterId}
              value={filters.semester}
              onChange={event => updateFilterParam('semester', event.target.value)}
              className={inputClass}
            >
              <option value=''>Tất cả</option>
              {semesters.map(sem => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>

          <div className='space-y-1.5 md:col-span-2'>
            <label htmlFor={openId} className='block text-sm font-medium text-fg'>
              Đăng ký
            </label>
            <select
              id={openId}
              value={filters.isOpen}
              onChange={event => updateFilterParam('isOpen', event.target.value)}
              className={inputClass}
            >
              <option value=''>Tất cả</option>
              <option value='true'>Đang mở</option>
              <option value='false'>Đã đóng</option>
            </select>
          </div>

          <div className='space-y-1.5 md:col-span-2'>
            <label htmlFor={pubId} className='block text-sm font-medium text-fg'>
              Công bố điểm
            </label>
            <select
              id={pubId}
              value={filters.publicationState}
              onChange={event => updateFilterParam('publicationState', event.target.value)}
              className={inputClass}
            >
              <option value=''>Tất cả</option>
              <option value='UNPUBLISHED'>Chưa công bố</option>
              <option value='PUBLISHED'>Đã công bố</option>
              <option value='CHANGED'>Bản nháp mới</option>
            </select>
          </div>

          <div className='flex flex-wrap items-center justify-end gap-2 md:col-span-12'>
            {hasFilters ? (
              <Button variant='outline' size='md' icon={RotateCcw} onClick={handleClearFilters}>
                Xóa bộ lọc
              </Button>
            ) : null}
            <Button type='submit' variant='primary' size='md' icon={Search}>
              Tìm lớp
            </Button>
          </div>
        </form>
      </section>

      <div className='flex flex-wrap items-center justify-between gap-2 text-sm text-fg-2' aria-live='polite'>
        <p className='flex items-center gap-2'>
          <FolderKanban className='h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
          {filters.publicationState ? (
            <span>
              Hiển thị <strong className='font-semibold text-fg tabular-nums'>{filteredItems.length}</strong> /{' '}
              <strong className='font-semibold text-fg tabular-nums'>{allItems.length}</strong> lớp học phần
            </span>
          ) : (
            <span>
              Tìm thấy <strong className='font-semibold text-fg tabular-nums'>{allItems.length}</strong> lớp học phần
            </span>
          )}
        </p>
        {hasFilters ? <span className='text-[13px] text-fg-2'>Đang áp dụng bộ lọc</span> : null}
      </div>

      <Feedback
        loading={classesQuery.isPending}
        error={classesQuery.isError ? classesQuery.error : null}
        onRetry={() => classesQuery.refetch()}
        loadingText='Đang tải danh sách lớp học phần…'
        empty={
          !classesQuery.isPending && !classesQuery.isError && filteredItems.length === 0
            ? {
                title: hasFilters
                  ? 'Không có lớp học phần khớp bộ lọc hiện tại.'
                  : 'Chưa có lớp học phần nào trong hệ thống.',
                description: hasFilters
                  ? 'Thử thay đổi từ khóa hoặc xóa bộ lọc để xem toàn bộ danh sách lớp.'
                  : 'Các lớp do giảng viên tạo sẽ xuất hiện tại đây để bạn theo dõi và phân công.',
                action: hasFilters ? (
                  <Button variant='outline' size='md' icon={RotateCcw} onClick={handleClearFilters}>
                    Xóa bộ lọc
                  </Button>
                ) : null,
              }
            : false
        }
      >
        <div
          className='hidden overflow-x-auto rounded-card border border-line bg-raised shadow-[var(--shadow-card)] md:block'
          tabIndex={0}
          role='region'
          aria-label='Bảng phân công lớp học phần'
        >
          <table className='w-full border-collapse text-left'>
            <thead>
              <tr className='border-b border-line bg-canvas text-xs font-semibold tracking-wide text-fg-2 uppercase'>
                <th scope='col' className='px-4 py-3'>
                  Lớp học phần
                </th>
                <th scope='col' className='px-4 py-3'>
                  Học kỳ
                </th>
                <th scope='col' className='px-4 py-3'>
                  Giảng viên phụ trách
                </th>
                <th scope='col' className='px-4 py-3'>
                  Lịch học
                </th>
                <th scope='col' className='px-4 py-3'>
                  Sĩ số
                </th>
                <th scope='col' className='px-4 py-3'>
                  Trạng thái
                </th>
                <th scope='col' className='px-4 py-3 text-right'>
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className='divide-y divide-line'>
              {filteredItems.map(course => (
                <tr key={course.id} className='hover:bg-hover/60'>
                  <td className='px-4 py-3'>
                    <div className='space-y-0.5'>
                      <p className='font-semibold text-fg tabular-nums'>{course.code}</p>
                      <p className='text-fg-2'>{course.name}</p>
                    </div>
                  </td>
                  <td className='px-4 py-3 whitespace-nowrap tabular-nums'>
                    <div className='text-fg'>{course.semester}</div>
                    <div className='text-xs text-fg-2'>{course.academicYear} · {course.credits} tín chỉ</div>
                  </td>
                  <td className='px-4 py-3'>
                    {course.teacher ? (
                      <div>
                        <p className='font-medium text-fg'>{course.teacher.fullName}</p>
                        <p className='text-xs text-fg-2 tabular-nums'>{course.teacher.code}</p>
                      </div>
                    ) : (
                      <span className='text-fg-2'>Chưa phân công</span>
                    )}
                  </td>
                  <td className='px-4 py-3 text-xs tabular-nums'>
                    <div className='space-y-0.5 text-fg'>
                      {(course.slots || []).map((slot, index) => (
                        <div key={`${slot.weekday}-${slot.start}-${slot.end}-${index}`}>{formatSlot(slot)}</div>
                      ))}
                    </div>
                    {course.startsOn && course.endsOn ? (
                      <p className='mt-1 text-fg-2'>
                        {formatDate(course.startsOn)} – {formatDate(course.endsOn)}
                      </p>
                    ) : null}
                  </td>
                  <td className='px-4 py-3 font-semibold text-fg tabular-nums whitespace-nowrap'>
                    {course.enrolledCount}/{course.capacity}
                  </td>
                  <td className='px-4 py-3'>
                    <div className='flex flex-col items-start gap-1.5'>
                      <OpenStatusBadge isOpen={course.isOpen} />
                      <PublicationBadge state={course.publicationState} />
                    </div>
                  </td>
                  <td className='px-4 py-3 text-right whitespace-nowrap'>
                    <Button
                      variant='outline'
                      size='sm'
                      icon={UserCog}
                      onClick={() => openAssignDialog(course)}
                    >
                      Phân công
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className='space-y-3 md:hidden'>
          {filteredItems.map(course => (
            <article
              key={course.id}
              className='space-y-3 rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
            >
              <div className='flex flex-wrap items-start justify-between gap-2'>
                <div className='min-w-0 space-y-1'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='rounded-lg border border-line bg-canvas px-2 py-0.5 text-xs font-semibold text-fg tabular-nums'>
                      {course.code}
                    </span>
                    <span className='text-xs text-fg-2 tabular-nums'>
                      {course.semester} · {course.academicYear} · {course.credits} tín chỉ
                    </span>
                  </div>
                  <h2 className='text-base font-semibold text-fg [overflow-wrap:anywhere]'>{course.name}</h2>
                </div>
                <OpenStatusBadge isOpen={course.isOpen} />
              </div>

              <dl className='space-y-1.5 text-sm text-fg-2'>
                <div className='flex items-start gap-2'>
                  <User className='mt-0.5 h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
                  <div>
                    <dt className='sr-only'>Giảng viên phụ trách</dt>
                    <dd className='text-fg'>
                      {course.teacher
                        ? `${course.teacher.fullName} (${course.teacher.code})`
                        : 'Chưa phân công'}
                    </dd>
                  </div>
                </div>
                <div className='flex items-start gap-2'>
                  <Clock className='mt-0.5 h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
                  <div className='tabular-nums'>
                    <dt className='sr-only'>Lịch học</dt>
                    <dd className='space-y-0.5 text-fg'>
                      {(course.slots || []).map((slot, index) => (
                        <div key={`${slot.weekday}-${slot.start}-${slot.end}-${index}`}>{formatSlot(slot)}</div>
                      ))}
                    </dd>
                  </div>
                </div>
                {course.startsOn && course.endsOn ? (
                  <div className='flex items-start gap-2'>
                    <Calendar className='mt-0.5 h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
                    <dd className='text-xs tabular-nums'>
                      {formatDate(course.startsOn)} – {formatDate(course.endsOn)}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div className='flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3'>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='text-xs font-semibold text-fg tabular-nums'>
                    Sĩ số: {course.enrolledCount}/{course.capacity}
                  </span>
                  <PublicationBadge state={course.publicationState} />
                </div>
                <Button
                  variant='outline'
                  size='sm'
                  icon={UserCog}
                  onClick={() => openAssignDialog(course)}
                >
                  Phân công
                </Button>
              </div>
            </article>
          ))}
        </div>
      </Feedback>

      {/* Dialog phân công giảng viên */}
      <Dialog.Root
        open={Boolean(assignTarget)}
        onOpenChange={nextOpen => {
          if (!nextOpen) closeAssignDialog();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
          <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
            <div className='flex items-start justify-between gap-3'>
              <div className='min-w-0 flex-1'>
                <Dialog.Title className='text-lg font-semibold text-fg'>
                  Phân công giảng viên
                </Dialog.Title>
                {assignTarget ? (
                  <Dialog.Description className='mt-1 text-sm text-fg-2 [overflow-wrap:anywhere]'>
                    Lớp <strong className='text-fg tabular-nums'>{assignTarget.code}</strong> — {assignTarget.name} (
                    {assignTarget.semester} · {assignTarget.academicYear}).
                  </Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close asChild>
                <Button
                  variant='ghost'
                  size='icon'
                  icon={X}
                  aria-label='Đóng hộp thoại'
                  disabled={assignMutation.isPending}
                />
              </Dialog.Close>
            </div>

            {assignTarget?.teacher ? (
              <div className='mt-4 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm'>
                <p className='text-xs font-medium text-fg-2'>Giảng viên hiện tại</p>
                <p className='mt-0.5 font-semibold text-fg'>
                  {assignTarget.teacher.fullName}{' '}
                  <span className='font-normal text-fg-2 tabular-nums'>({assignTarget.teacher.code})</span>
                </p>
              </div>
            ) : null}

            {assignError ? (
              <div
                role='alert'
                className='mt-4 flex items-start gap-2.5 rounded-xl border border-danger/60 bg-canvas p-3.5 text-sm text-danger'
              >
                <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                <div className='space-y-1'>
                  <p className='font-semibold'>
                    {assignError.code === 'INVALID_TEACHER'
                      ? 'Giảng viên không hợp lệ'
                      : 'Không thể phân công giảng viên'}
                  </p>
                  <p className='text-fg'>{assignError.message}</p>
                </div>
              </div>
            ) : null}

            {teachersQuery.isPending ? (
              <p role='status' aria-live='polite' className='mt-4 text-sm text-fg-2'>
                Đang tải danh sách giảng viên hoạt động…
              </p>
            ) : teachersQuery.isError ? (
              <div
                role='alert'
                className='mt-4 space-y-2 rounded-xl border border-danger/60 bg-canvas p-3.5 text-sm text-danger'
              >
                <p>{errMsg(teachersQuery.error)}</p>
                <Button variant='outline' size='sm' icon={RefreshCw} onClick={() => teachersQuery.refetch()}>
                  Tải lại danh sách giảng viên
                </Button>
              </div>
            ) : activeTeachers.length === 0 ? (
              <div className='mt-4 space-y-3 rounded-xl border border-warning/40 bg-canvas p-3.5 text-sm text-warning-fg'>
                <p>Chưa có tài khoản giảng viên nào đang hoạt động để phân công.</p>
                <Button variant='outline' size='sm' to='/quan-tri/tai-khoan' onClick={closeAssignDialog}>
                  Đi tới quản lý tài khoản
                </Button>
              </div>
            ) : (
              <form onSubmit={handleAssignSubmit} className='mt-4 space-y-4'>
                <FormField
                  label='Chọn giảng viên phụ trách'
                  required
                  hint='Chỉ hiển thị tài khoản giảng viên đang hoạt động. Quyền phụ trách mới có hiệu lực ngay lập tức.'
                >
                  <select
                    value={selectedTeacherId}
                    onChange={event => {
                      setSelectedTeacherId(event.target.value);
                      if (assignError) setAssignError(null);
                    }}
                    disabled={assignMutation.isPending}
                    className={inputClass}
                  >
                    <option value=''>-- Chọn giảng viên --</option>
                    {activeTeachers.map(teacher => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.fullName} ({teacher.code})
                        {teacher.id === assignTarget?.teacher?.id ? ' — Đang phụ trách' : ''}
                      </option>
                    ))}
                  </select>
                </FormField>

                <div className='flex flex-wrap justify-end gap-2 pt-2'>
                  <Dialog.Close asChild>
                    <Button variant='outline' size='md' disabled={assignMutation.isPending}>
                      Hủy
                    </Button>
                  </Dialog.Close>
                  <Button
                    type='submit'
                    variant='brand'
                    size='md'
                    icon={UserCog}
                    loading={assignMutation.isPending}
                  >
                    Lưu phân công
                  </Button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
