import ExamDialog from '../components/ExamDialog';
import { Suspense, lazy, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Library,
  Info,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  User,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import Button from '../components/ui/Button';
import Feedback from '../components/ui/Feedback';
import { errMsg } from '../lib/api';
import {
  classQueryKey,
  fetchClass,
  formatDate,
  formatSlot,
  invalidateClassQueries,
  setClassRegistration,
  useWithdrawMutation,
} from '../lib/classes';
import { cn } from '../lib/cn';

const LearningPanel = lazy(() => import('../components/LearningPanel'));
const Roster = lazy(() => import('../components/Roster'));
const AttendancePanel = lazy(() => import('../components/AttendancePanel'));
const GradebookPanel = lazy(() => import('../components/GradebookPanel'));
const ResultsPanel = lazy(() => import('../components/ResultsPanel'));
const StatsPanel = lazy(() => import('../components/StatsPanel'));

const SEMESTER_STRIPS = [
  'bg-brand',
  'bg-emerald-600 dark:bg-emerald-400',
  'bg-amber-600 dark:bg-amber-400',
  'bg-violet-600 dark:bg-violet-400',
  'bg-cyan-600 dark:bg-cyan-400',
  'bg-rose-600 dark:bg-rose-400',
];

const PUBLICATION_LABELS = {
  UNPUBLISHED: 'Chưa công bố',
  PUBLISHED: 'Đã công bố',
  CHANGED: 'Bản nháp mới chưa công bố',
};

function getSemesterStrip(academicYear, semester) {
  const key = `${academicYear || ''}|${semester || ''}`;
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SEMESTER_STRIPS[hash % SEMESTER_STRIPS.length];
}

function getBackTarget(role) {
  if (role === 'TEACHER') {
    return { to: '/giang-day/lop', label: 'Quay lại lớp giảng dạy' };
  }
  if (role === 'STUDENT') {
    return { to: '/lop-cua-toi', label: 'Quay lại lớp của tôi' };
  }
  if (role === 'ADMIN') {
    return { to: '/quan-tri/lop-hoc-phan', label: 'Quay lại quản lý lớp học phần' };
  }
  return { to: '/', label: 'Quay lại trang chủ' };
}

function getAvailableTabs(role) {
  if (role === 'TEACHER') {
    return [
      { value: 'overview', label: 'Tổng quan', icon: Info },
      { value: 'students', label: 'Sinh viên', icon: Users },
      { value: 'materials', label: 'Tài liệu', icon: Library },
      { value: 'attendance', label: 'Điểm danh', icon: ClipboardCheck },
      { value: 'grades', label: 'Bảng điểm', icon: FileSpreadsheet },
      { value: 'stats', label: 'Thống kê', icon: BarChart3 },
    ];
  }
  if (role === 'STUDENT') {
    return [
      { value: 'overview', label: 'Thông tin', icon: Info },
      { value: 'materials', label: 'Tài liệu', icon: Library },
      { value: 'attendance', label: 'Điểm danh', icon: ClipboardCheck },
      { value: 'results', label: 'Kết quả', icon: Award },
    ];
  }
  return [{ value: 'overview', label: 'Thông tin', icon: Info }];
}

function PanelFallback({ label }) {
  return <Feedback loading loadingText={label} />;
}

export default function ClassPage() {
  const { classId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [examOpen, setExamOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const actionLockRef = useRef(false);
  const progressId = useId();
  const withdrawReasonId = useId();

  const role = user?.role;
  const isTeacher = role === 'TEACHER';
  const isStudent = role === 'STUDENT';
  const isAdmin = role === 'ADMIN';
  const backTarget = getBackTarget(role);
  const tabs = useMemo(() => getAvailableTabs(role), [role]);

  const rawTab = searchParams.get('tab');
  const activeTab = tabs.some(tab => tab.value === rawTab) ? rawTab : 'overview';

  useEffect(() => {
    setExamOpen(false);
    setWithdrawOpen(false);
    setNotice(null);
    setActionError(null);
  }, [classId, user?.id]);

  const classQuery = useQuery({
    queryKey: classQueryKey(user?.id, classId),
    queryFn: () => fetchClass(classId),
    enabled: Boolean(user?.id && classId),
    refetchOnMount: 'always',
  });

  const registrationMutation = useMutation({
    mutationFn: nextIsOpen => setClassRegistration(classId, nextIsOpen),
    onSuccess: updated => {
      if (user?.id && classId) {
        queryClient.setQueryData(classQueryKey(user.id, classId), updated);
      }
      return invalidateClassQueries(queryClient, user?.id);
    },
    onError: error => {
      const status = error?.response?.status;
      if (status === 403 || status === 404 || status === 409) {
        void invalidateClassQueries(queryClient, user?.id);
      }
    },
  });

  const withdrawMutation = useWithdrawMutation(user?.id);

  const course = classQuery.data || null;
  const canWithdraw = Boolean(isStudent && course?.enrolled && course?.isOpen);
  const isWithdrawDialogOpen = withdrawOpen && canWithdraw;

  useEffect(() => {
    if (withdrawOpen && !canWithdraw) {
      setWithdrawOpen(false);
    }
  }, [withdrawOpen, canWithdraw]);

  function handleTabChange(nextTab) {
    if (!tabs.some(tab => tab.value === nextTab)) return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  }

  async function handleToggleRegistration() {
    if (!isTeacher || !course || actionLockRef.current || registrationMutation.isPending) return;
    const nextIsOpen = !course.isOpen;
    actionLockRef.current = true;
    setActionError(null);
    setNotice(null);
    try {
      const updated = await registrationMutation.mutateAsync(nextIsOpen);
      setNotice(
        updated.isOpen
          ? `Đã mở đăng ký cho lớp ${updated.code}. Sinh viên hiện có thể đăng ký hoặc rút lớp.`
          : `Đã đóng đăng ký cho lớp ${updated.code}. Sinh viên không thể đăng ký thêm hoặc rút lớp.`
      );
    } catch (error) {
      setActionError(errMsg(error));
    } finally {
      actionLockRef.current = false;
    }
  }

  async function handleConfirmWithdraw() {
    if (!canWithdraw || actionLockRef.current || withdrawMutation.isPending) {
      setWithdrawOpen(false);
      return;
    }
    actionLockRef.current = true;
    setActionError(null);
    setNotice(null);
    setWithdrawOpen(false);
    try {
      await withdrawMutation.mutateAsync(classId);
      navigate('/lop-cua-toi', { replace: true });
    } catch (error) {
      setActionError(errMsg(error));
    } finally {
      actionLockRef.current = false;
    }
  }

  if (classQuery.isLoading) {
    return (
      <div className='w-full space-y-panel'>
        <div>
          <Button variant='ghost' size='sm' icon={ArrowLeft} to={backTarget.to}>
            {backTarget.label}
          </Button>
        </div>
        <Feedback loading loadingText='Đang tải thông tin lớp học phần…' />
      </div>
    );
  }

  if (classQuery.isError) {
    const status = classQuery.error?.response?.status;
    const isDenied = status === 403;
    const isMissing = status === 404 || status === 400;
    const heading = isDenied
      ? 'Không có quyền truy cập lớp học phần này'
      : isMissing
        ? 'Không tìm thấy lớp học phần'
        : 'Không thể tải thông tin lớp học phần';

    return (
      <div className='mx-auto w-full max-w-3xl space-y-4'>
        <div>
          <Button variant='ghost' size='sm' icon={ArrowLeft} to={backTarget.to}>
            {backTarget.label}
          </Button>
        </div>
        <div
          role='alert'
          className='rounded-card border border-danger/50 bg-raised p-6 shadow-[var(--shadow-card)]'
        >
          <div className='flex items-start gap-3'>
            {isDenied ? (
              <ShieldAlert className='mt-0.5 h-6 w-6 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
            ) : (
              <AlertCircle className='mt-0.5 h-6 w-6 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
            )}
            <div className='min-w-0 flex-1 space-y-2'>
              <h1 className='text-xl font-semibold text-fg'>{heading}</h1>
              <p className='text-sm text-fg-2 [overflow-wrap:anywhere]'>{errMsg(classQuery.error)}</p>
              <div className='flex flex-wrap items-center gap-2 pt-2'>
                <Button variant='brand' size='md' icon={ArrowLeft} to={backTarget.to}>
                  {backTarget.label}
                </Button>
                {isStudent ? (
                  <Button variant='outline' size='md' icon={Search} to='/tim-lop'>
                    Tìm lớp học phần
                  </Button>
                ) : null}
                {!isDenied && !isMissing ? (
                  <Button variant='outline' size='md' icon={RefreshCw} onClick={() => classQuery.refetch()}>
                    Thử lại
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!course) return null;

  const enrolledCount = Number(course.enrolledCount) || 0;
  const capacity = Number(course.capacity) || 0;
  const isFull = capacity > 0 && enrolledCount >= capacity;
  const remaining = Math.max(0, capacity - enrolledCount);
  const fillPercent = capacity > 0 ? Math.min(100, Math.round((enrolledCount / capacity) * 100)) : 0;
  const progressBarColor = isFull ? 'bg-danger' : fillPercent >= 85 ? 'bg-warning' : 'bg-brand';
  const stripClass = getSemesterStrip(course.academicYear, course.semester);
  const slots = Array.isArray(course.slots) ? course.slots : [];
  const dateRange =
    course.startsOn && course.endsOn ? `${formatDate(course.startsOn)} – ${formatDate(course.endsOn)}` : '—';
  const publicationLabel = course.publicationState ? PUBLICATION_LABELS[course.publicationState] : null;
  const studentWithdrawReason =
    isStudent && course.enrolled && !course.isOpen ? 'Lớp đã đóng đăng ký, không thể rút lớp.' : null;

  return (
    <div className='w-full space-y-panel'>
      <div>
        <Button variant='ghost' size='sm' icon={ArrowLeft} to={backTarget.to}>
          {backTarget.label}
        </Button>
      </div>

      <header className='overflow-hidden rounded-card border border-line bg-raised shadow-[var(--shadow-card)]'>
        <div className={cn('h-1.5 w-full', stripClass)} aria-hidden='true' />
        <div className='flex flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-start lg:justify-between'>
          <div className='min-w-0 flex-1 space-y-2.5'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className='inline-flex max-w-full items-center rounded-lg border border-line bg-canvas px-2.5 py-0.5 text-xs font-semibold tracking-wide text-fg tabular-nums [overflow-wrap:anywhere]'>
                {course.code}
              </span>
              <span className='text-[13px] leading-[18px] text-fg-2 tabular-nums'>
                {course.semester} · {course.academicYear} · {course.credits} tín chỉ
              </span>
              {isStudent && course.enrolled ? (
                <span className='inline-flex items-center gap-1 rounded-full border border-brand/40 bg-hover px-2.5 py-0.5 text-xs font-medium text-fg'>
                  <UserCheck className='h-3.5 w-3.5 shrink-0 text-brand' strokeWidth={2} aria-hidden='true' />
                  <span>Đang học</span>
                </span>
              ) : null}
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                  course.isOpen
                    ? 'border-success/40 bg-raised text-success'
                    : 'border-line-2 bg-canvas text-fg-2'
                )}
              >
                {course.isOpen ? (
                  <CheckCircle2 className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
                ) : (
                  <Lock className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
                )}
                <span>{course.isOpen ? 'Đang mở đăng ký' : 'Đã đóng đăng ký'}</span>
              </span>
            </div>

            <h1 className='min-w-0 [overflow-wrap:anywhere]'>{course.name}</h1>

            <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-2'>
              {course.department && <span>{course.department.name} · {course.department.faculty.name}</span>}
              {course.teacher ? (
                <span className='inline-flex items-center gap-1.5'>
                  <User className='h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                  <span className='text-fg [overflow-wrap:anywhere]'>{course.teacher.fullName}</span>
                  {course.teacher.code ? (
                    <span className='text-xs text-fg-2 tabular-nums'>({course.teacher.code})</span>
                  ) : null}
                </span>
              ) : null}
              <span className='inline-flex items-center gap-1.5 tabular-nums'>
                <Users className='h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                <span>
                  Sĩ số:{' '}
                  <strong className={cn('font-semibold', isFull ? 'text-danger' : 'text-fg')}>
                    {enrolledCount}/{capacity}
                  </strong>
                </span>
              </span>
              {(isTeacher || isAdmin) && publicationLabel ? (
                <span>
                  Trạng thái điểm: <strong className='font-medium text-fg'>{publicationLabel}</strong>
                </span>
              ) : null}
            </div>
          </div>

          {isTeacher ? (
            <div className='flex shrink-0 flex-wrap items-center gap-2'>
              <Button variant='outline' icon={Calendar} onClick={() => setExamOpen(true)}>Tạo lịch thi</Button>
              {examOpen && <ExamDialog
                initialId={course.id}
                courses={[{ ...course, studentCount: course.enrolledCount }]}
                close={() => setExamOpen(false)}
                onCreated={exam => {
                  setExamOpen(false);
                  setNotice(`Đã tạo lịch thi đợt ${exam.round} ngày ${exam.date.split('-').reverse().join('/')} lúc ${exam.time} tại phòng ${exam.room}.`);
                  queryClient.invalidateQueries({ queryKey: [user.id, 'exams'] });
                }}
              />}
              <Button
                type='button'
                variant={course.isOpen ? 'outline' : 'brand'}
                size='md'
                icon={course.isOpen ? Lock : CheckCircle2}
                loading={registrationMutation.isPending}
                disabled={registrationMutation.isPending}
                onClick={handleToggleRegistration}
              >
                {course.isOpen ? 'Đóng đăng ký' : 'Mở đăng ký'}
              </Button>
            </div>
          ) : isStudent && course.enrolled ? (
            <div className='flex shrink-0 flex-col items-start gap-2 sm:items-end'>
              <Dialog.Root
                open={isWithdrawDialogOpen}
                onOpenChange={nextOpen => setWithdrawOpen(nextOpen && canWithdraw)}
              >
                <Dialog.Trigger asChild>
                  <Button
                    type='button'
                    variant='outline'
                    size='md'
                    icon={UserMinus}
                    disabled={!canWithdraw || withdrawMutation.isPending}
                    loading={withdrawMutation.isPending}
                    aria-describedby={studentWithdrawReason ? withdrawReasonId : undefined}
                  >
                    Rút lớp
                  </Button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
                  <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
                    <div className='flex items-start justify-between gap-3'>
                      <Dialog.Title className='min-w-0 flex-1 text-lg font-semibold text-fg [overflow-wrap:anywhere]'>
                        Xác nhận rút lớp {course.code}
                      </Dialog.Title>
                      <Dialog.Close asChild>
                        <Button variant='ghost' size='icon' icon={X} aria-label='Đóng hộp thoại xác nhận rút lớp' />
                      </Dialog.Close>
                    </div>
                    <Dialog.Description className='mt-2 text-sm text-fg-2 [overflow-wrap:anywhere]'>
                      Bạn muốn rút khỏi lớp{' '}
                      <span className='font-medium text-fg [overflow-wrap:anywhere]'>{course.name}</span>? Sau khi rút,
                      bạn sẽ không còn truy cập chi tiết lớp này, nhưng lịch sử điểm danh và kết quả đã công bố vẫn được
                      bảo lưu nếu bạn đăng ký lại khi lớp còn mở.
                    </Dialog.Description>
                    <div className='mt-6 flex flex-wrap justify-end gap-2'>
                      <Dialog.Close asChild>
                        <Button type='button' variant='outline' size='md' disabled={withdrawMutation.isPending}>
                          Hủy
                        </Button>
                      </Dialog.Close>
                      <Button
                        type='button'
                        variant='danger'
                        size='md'
                        icon={UserMinus}
                        disabled={!canWithdraw || withdrawMutation.isPending}
                        loading={withdrawMutation.isPending}
                        onClick={handleConfirmWithdraw}
                      >
                        Xác nhận rút lớp
                      </Button>
                    </div>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
              {studentWithdrawReason ? (
                <p
                  id={withdrawReasonId}
                  className='flex items-start gap-1.5 text-[13px] leading-[18px] font-medium text-warning-fg'
                >
                  <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0 text-warning' strokeWidth={1.75} aria-hidden='true' />
                  <span>{studentWithdrawReason}</span>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      <div aria-live='polite' className='empty:hidden'>
        {notice ? (
          <div className='flex items-start gap-2 rounded-card border border-success/40 bg-raised px-4 py-3 text-sm font-medium text-success shadow-[var(--shadow-card)]'>
            <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
            <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{notice}</span>
          </div>
        ) : null}
      </div>

      {actionError ? (
        <div
          role='alert'
          className='flex items-start gap-2 rounded-card border border-danger/50 bg-raised px-4 py-3 text-sm font-medium text-danger shadow-[var(--shadow-card)]'
        >
          <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
          <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{actionError}</span>
        </div>
      ) : null}

      <Tabs.Root value={activeTab} onValueChange={handleTabChange} className='space-y-panel'>
        <div className='sticky top-16 z-20 -mx-4 border-b border-line bg-canvas/95 px-4 backdrop-blur-xs'>
          <Tabs.List
            aria-label='Các mục chi tiết lớp học phần'
            className='flex gap-1 overflow-x-auto py-1.5'
          >
            {tabs.map(tab => {
              const Icon = tab.icon;
              return (
                <Tabs.Trigger
                  key={tab.value}
                  value={tab.value}
                  className='inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-medium text-fg-2 motion-safe:transition-colors motion-safe:duration-150 hover:bg-hover hover:text-fg data-[state=active]:bg-brand data-[state=active]:text-brand-fg'
                >
                  <Icon className='h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                  <span>{tab.label}</span>
                </Tabs.Trigger>
              );
            })}
          </Tabs.List>
        </div>

        <Tabs.Content value='overview' className='space-y-panel focus:outline-none'>
          <div className='grid min-w-0 grid-cols-1 gap-panel lg:grid-cols-4'>
            <section
              aria-label='Thông tin chung'
              className='rounded-card border border-line bg-raised p-5 shadow-[var(--shadow-card)] lg:col-span-2'
            >
              <h2 className='text-base font-semibold text-fg'>Thông tin học phần</h2>
              <dl className='mt-4 divide-y divide-line text-sm'>
                <div className='grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-3'>
                  <dt className='text-fg-2'>Mã lớp học phần</dt>
                  <dd className='font-semibold text-fg tabular-nums sm:col-span-2 [overflow-wrap:anywhere]'>
                    {course.code}
                  </dd>
                </div>
                <div className='grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-3'>
                  <dt className='text-fg-2'>Tên học phần</dt>
                  <dd className='font-medium text-fg sm:col-span-2 [overflow-wrap:anywhere]'>{course.name}</dd>
                </div>
                <div className='grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-3'>
                  <dt className='text-fg-2'>Học kỳ / Năm học</dt>
                  <dd className='text-fg tabular-nums sm:col-span-2'>
                    {course.semester} · {course.academicYear} · {course.credits} tín chỉ
                  </dd>
                </div>
                <div className='grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-3'>
                  <dt className='text-fg-2'>Giảng viên phụ trách</dt>
                  <dd className='text-fg sm:col-span-2 [overflow-wrap:anywhere]'>
                    {course.teacher?.fullName || '—'}
                    {course.teacher?.code ? (
                      <span className='ml-1.5 text-fg-2 tabular-nums'>({course.teacher.code})</span>
                    ) : null}
                  </dd>
                </div>
                <div className='grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-3'>
                  <dt className='text-fg-2'>Thời gian học</dt>
                  <dd className='text-fg tabular-nums sm:col-span-2'>{dateRange}</dd>
                </div>
                <div className='grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-3'>
                  <dt className='text-fg-2'>Trạng thái đăng ký</dt>
                  <dd className='font-medium sm:col-span-2'>
                    <span className={course.isOpen ? 'text-success' : 'text-fg-2'}>
                      {course.isOpen ? 'Đang mở đăng ký' : 'Đã đóng đăng ký'}
                    </span>
                  </dd>
                </div>
                {(isTeacher || isAdmin) && publicationLabel ? (
                  <div className='grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-3'>
                    <dt className='text-fg-2'>Trạng thái công bố điểm</dt>
                    <dd className='font-medium text-fg sm:col-span-2'>{publicationLabel}</dd>
                  </div>
                ) : null}
              </dl>
            </section>

            <div className='space-y-panel lg:col-span-2'>
              <section
                aria-label='Lịch học hàng tuần'
                className='rounded-card border border-line bg-raised p-5 shadow-[var(--shadow-card)]'
              >
                <div className='flex items-center gap-2'>
                  <Clock className='h-5 w-5 text-brand' strokeWidth={1.75} aria-hidden='true' />
                  <h2 className='text-base font-semibold text-fg'>Lịch học hàng tuần</h2>
                </div>
                {slots.length > 0 ? (
                  <ul className='mt-4 space-y-2'>
                    {slots.map((slot, index) => (
                      <li
                        key={`${slot.weekday}-${slot.start}-${slot.end}-${index}`}
                        className='flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-medium text-fg tabular-nums'
                      >
                        <span>{formatSlot(slot)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className='mt-3 text-sm text-fg-2'>Chưa có ca học.</p>
                )}
                <p className='mt-4 flex items-center gap-2 text-[13px] leading-[18px] text-fg-2 tabular-nums'>
                  <Calendar className='h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                  <span>Áp dụng từ {dateRange}</span>
                </p>
              </section>

              <section
                aria-label='Sĩ số lớp học phần'
                className='rounded-card border border-line bg-raised p-5 shadow-[var(--shadow-card)]'
              >
                <div className='flex items-center justify-between gap-2'>
                  <h2 id={progressId} className='text-base font-semibold text-fg'>
                    Sĩ số hiện tại
                  </h2>
                  <span className={cn('text-lg font-bold tabular-nums', isFull ? 'text-danger' : 'text-fg')}>
                    {enrolledCount}/{capacity}
                  </span>
                </div>
                <div
                  role='progressbar'
                  aria-labelledby={progressId}
                  aria-valuenow={enrolledCount}
                  aria-valuemin={0}
                  aria-valuemax={capacity}
                  className='mt-3 h-2.5 w-full overflow-hidden rounded-full bg-line'
                >
                  <div
                    className={cn('h-full rounded-full motion-safe:transition-[width] motion-safe:duration-150', progressBarColor)}
                    style={{ width: `${fillPercent}%` }}
                  />
                </div>
                <p className='mt-2.5 text-[13px] leading-[18px] text-fg-2 tabular-nums'>
                  {isFull ? 'Lớp đã đủ sĩ số tối đa.' : `Còn ${remaining} chỗ trống.`}
                </p>
                {isTeacher ? (
                  <div className='mt-4 flex flex-wrap gap-2'>
                    <Button
                      type='button'
                      variant='outline'
                      size='md'
                      icon={Users}
                      onClick={() => handleTabChange('students')}
                      className='flex-1'
                    >
                      Xem danh sách sinh viên
                    </Button>
                  </div>
                ) : isStudent ? (
                  <div className='mt-4 flex flex-wrap gap-2'>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      icon={ClipboardCheck}
                      onClick={() => handleTabChange('attendance')}
                      className='flex-1'
                    >
                      Xem điểm danh
                    </Button>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      icon={Award}
                      onClick={() => handleTabChange('results')}
                      className='flex-1'
                    >
                      Xem kết quả
                    </Button>
                  </div>
                ) : null}
              </section>
            </div>
          </div>
        </Tabs.Content>

        {isTeacher ? (
          <Tabs.Content value='students' className='focus:outline-none'>
            <Suspense fallback={<PanelFallback label='Đang tải danh sách sinh viên…' />}>
              <Roster classId={classId} />
            </Suspense>
          </Tabs.Content>
        ) : null}

        {isTeacher || isStudent ? (
          <Tabs.Content value='attendance' className='focus:outline-none'>
            <Suspense fallback={<PanelFallback label='Đang tải điểm danh…' />}>
              <AttendancePanel classId={classId} />
            </Suspense>
          </Tabs.Content>
        ) : null}

        {isTeacher ? (
          <Tabs.Content value='grades' className='focus:outline-none'>
            <Suspense fallback={<PanelFallback label='Đang tải bảng điểm…' />}>
              <GradebookPanel classId={classId} />
            </Suspense>
          </Tabs.Content>
        ) : null}

        {isTeacher ? (
          <Tabs.Content value='stats' className='focus:outline-none'>
            <Suspense fallback={<PanelFallback label='Đang tải thống kê lớp…' />}>
              <StatsPanel classId={classId} />
            </Suspense>
          </Tabs.Content>
        ) : null}

        {isStudent ? (
          <Tabs.Content value='results' className='focus:outline-none'>
            <Suspense fallback={<PanelFallback label='Đang tải kết quả học tập…' />}>
              <ResultsPanel classId={classId} />
            </Suspense>
          </Tabs.Content>
        ) : null}
        <Tabs.Content value='materials' className='focus:outline-none'>
          <Suspense fallback={<PanelFallback label='Đang tải tài liệu…' />}>
            <LearningPanel key={classId} classId={classId} contextName={course.code} />
          </Suspense>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
