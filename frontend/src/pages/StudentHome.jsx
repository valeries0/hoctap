import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  RefreshCw,
  Search,
  User,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import {
  formatNotificationTime,
  getNotificationCopy,
  getNotificationTarget,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '../components/NotificationBell';
import Button from '../components/ui/Button';
import Feedback from '../components/ui/Feedback';
import { errMsg, get } from '../lib/api';
import { formatDate, formatSlot } from '../lib/classes';
import { cn } from '../lib/cn';

const MAX_RECENT_NOTIFICATIONS = 5;

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const SEMESTER_STRIPS = [
  'bg-brand',
  'bg-emerald-600 dark:bg-emerald-400',
  'bg-amber-600 dark:bg-amber-400',
  'bg-violet-600 dark:bg-violet-400',
  'bg-cyan-600 dark:bg-cyan-400',
  'bg-rose-600 dark:bg-rose-400',
];

function getVietnamToday() {
  const parts = VN_DATE_FORMATTER.formatToParts(new Date());
  let year = '';
  let month = '';
  let day = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year}-${month}-${day}`;
}

function getSemesterStrip(academicYear, semester) {
  const key = `${academicYear || ''}|${semester || ''}`;
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SEMESTER_STRIPS[hash % SEMESTER_STRIPS.length];
}

function SummaryCard({ label, value, hint, icon: Icon, tone = 'default', to }) {
  const valueClass =
    tone === 'danger'
      ? 'text-danger'
      : tone === 'brand'
        ? 'text-brand'
        : tone === 'success'
          ? 'text-success'
          : 'text-fg';

  const content = (
    <>
      <div className='flex items-start justify-between gap-2'>
        <p className='text-[13px] leading-[18px] font-medium text-fg-2'>{label}</p>
        <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-fg-2'>
          <Icon className='h-4 w-4' strokeWidth={1.75} aria-hidden='true' />
        </span>
      </div>
      <p className={cn('mt-3 text-2xl leading-8 font-bold tracking-tight tabular-nums', valueClass)}>
        {value}
      </p>
      {hint ? <p className='mt-1 text-[13px] leading-[18px] text-fg-2'>{hint}</p> : null}
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className='flex min-w-0 flex-col justify-between rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] motion-safe:transition-colors motion-safe:duration-150 hover:border-brand hover:bg-hover'
      >
        {content}
      </Link>
    );
  }

  return (
    <article className='flex min-w-0 flex-col justify-between rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)]'>
      {content}
    </article>
  );
}

export default function StudentHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busyNotificationId, setBusyNotificationId] = useState(null);
  const [notificationError, setNotificationError] = useState(null);
  const pendingRef = useRef(new Set());

  const isStudent = user?.role === 'STUDENT';

  const dashboardQuery = useQuery({
    queryKey: [user?.id, 'dashboard', 'STUDENT'],
    queryFn: () => get('/dashboard'),
    enabled: Boolean(user?.id && isStudent),
    refetchOnMount: 'always',
  });

  const notificationsQuery = useNotificationsQuery(isStudent ? user?.id : null);
  const markReadMutation = useMarkNotificationReadMutation(user?.id);

  const data = dashboardQuery.data || null;
  const classes = Array.isArray(data?.classes) ? data.classes : [];
  const todayItems = Array.isArray(data?.today) ? data.today : [];
  const attendanceList = Array.isArray(data?.attendance) ? data.attendance : [];

  const absentByClassId = new Map();
  let totalAbsent = 0;
  let classesWithAbsence = 0;
  for (const row of attendanceList) {
    const count = Number(row?.absent) || 0;
    absentByClassId.set(row.classId, count);
    totalAbsent += count;
    if (count > 0) classesWithAbsence += 1;
  }

  const notificationItems = Array.isArray(notificationsQuery.data?.items)
    ? notificationsQuery.data.items
    : [];
  const recentNotifications = notificationItems.slice(0, MAX_RECENT_NOTIFICATIONS);
  const unreadCount =
    notificationsQuery.data !== undefined
      ? Number(notificationsQuery.data?.unreadCount) || 0
      : Number(data?.unreadCount) || 0;

  const todayIso = todayItems[0]?.date || getVietnamToday();
  const isRefreshing =
    (dashboardQuery.isFetching && !dashboardQuery.isLoading) ||
    (notificationsQuery.isFetching && !notificationsQuery.isLoading);

  function handleRefresh() {
    setNotificationError(null);
    void Promise.all([dashboardQuery.refetch(), notificationsQuery.refetch()]);
  }

  async function handleOpenNotification(item) {
    const target = getNotificationTarget(item);
    if (!target || pendingRef.current.has(item.id)) return;
    if (!item.readAt) {
      pendingRef.current.add(item.id);
      setBusyNotificationId(item.id);
      setNotificationError(null);
      try {
        await markReadMutation.mutateAsync(item.id);
      } catch (error) {
        setNotificationError(errMsg(error));
        return;
      } finally {
        pendingRef.current.delete(item.id);
        setBusyNotificationId(prev => (prev === item.id ? null : prev));
      }
    }
    navigate(target);
  }

  return (
    <div className='mx-auto w-full min-w-0 max-w-7xl space-y-5'>
      <header className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
        <div className='min-w-0 space-y-1'>
          <h1>Trang chủ</h1>
          <p className='text-sm text-fg-2 [overflow-wrap:anywhere]'>
            {user?.fullName ? `Xin chào ${user.fullName}` : 'Tổng quan học tập'} · Hôm nay{' '}
            <span className='font-medium text-fg tabular-nums'>{formatDate(todayIso)}</span>
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='brand' size='md' icon={Search} to='/tim-lop'>
            Tìm lớp học phần
          </Button>
          <Button variant='outline' size='md' icon={BookOpen} to='/lop-cua-toi'>
            Lớp của tôi
          </Button>
          <Button
            type='button'
            variant='outline'
            size='md'
            icon={RefreshCw}
            loading={isRefreshing}
            onClick={handleRefresh}
          >
            Làm mới
          </Button>
        </div>
      </header>

      <Feedback
        loading={dashboardQuery.isLoading}
        loadingText='Đang tải trang chủ sinh viên…'
        error={dashboardQuery.error}
        onRetry={() => dashboardQuery.refetch()}
      >
        <div className='space-y-5'>
          <section aria-label='Chỉ số học tập nhanh' className='grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4'>
            <SummaryCard
              label='Lớp đang học'
              value={String(classes.length)}
              hint='Nhấn để xem danh sách lớp'
              icon={BookOpen}
              tone='brand'
              to='/lop-cua-toi'
            />
            <SummaryCard
              label='Lịch hôm nay'
              value={String(todayItems.length)}
              hint={todayItems.length > 0 ? `${todayItems.length} ca học trong ngày` : 'Không có ca học hôm nay'}
              icon={Calendar}
              to='/thoi-khoa-bieu'
            />
            <SummaryCard
              label='Số buổi vắng'
              value={String(totalAbsent)}
              hint={
                totalAbsent > 0
                  ? `Trên ${classesWithAbsence} lớp đang học`
                  : 'Chưa có buổi vắng nào'
              }
              icon={ClipboardCheck}
              tone={totalAbsent > 0 ? 'danger' : 'success'}
            />
            <SummaryCard
              label='Thông báo chưa đọc'
              value={String(unreadCount)}
              hint={unreadCount > 0 ? 'Nhấn để mở danh sách thông báo' : 'Bạn đã đọc hết thông báo'}
              icon={Bell}
              tone={unreadCount > 0 ? 'brand' : 'default'}
              to='/thong-bao'
            />
          </section>

          <div className='grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-12'>
            <section
              aria-label='Lớp học phần đang học'
              className='space-y-4 rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5 lg:col-span-7'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <BookOpen className='h-5 w-5 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
                  <h2 className='text-base font-semibold text-fg'>Lớp đang học</h2>
                  <span className='inline-flex items-center rounded-full border border-line bg-canvas px-2 py-0.5 text-xs font-semibold text-fg tabular-nums'>
                    {classes.length}
                  </span>
                </div>
                <Button variant='ghost' size='sm' to='/lop-cua-toi' iconRight={ArrowRight}>
                  Xem tất cả
                </Button>
              </div>

              {classes.length === 0 ? (
                <div className='flex flex-col items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-8 text-center'>
                  <p className='text-sm font-medium text-fg'>Bạn chưa đăng ký lớp học phần nào</p>
                  <p className='max-w-sm text-xs text-fg-2'>
                    Tìm và đăng ký các lớp đang mở để theo dõi lịch học, điểm danh và kết quả học tập.
                  </p>
                  <Button variant='brand' size='sm' icon={Search} to='/tim-lop'>
                    Tìm lớp học phần
                  </Button>
                </div>
              ) : (
                <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                  {classes.map(cls => {
                    const absentCount = absentByClassId.get(cls.id) || 0;
                    const slots = Array.isArray(cls.slots) ? cls.slots : [];
                    const stripClass = getSemesterStrip(cls.academicYear, cls.semester);

                    return (
                      <article
                        key={cls.id}
                        className='flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-canvas'
                      >
                        <div className={cn('h-1 w-full shrink-0', stripClass)} aria-hidden='true' />
                        <div className='flex flex-1 flex-col gap-3 p-3.5'>
                          <div className='space-y-1.5'>
                            <div className='flex flex-wrap items-center justify-between gap-1.5'>
                              <span className='inline-flex items-center rounded-md border border-line bg-raised px-2 py-0.5 text-xs font-semibold text-fg tabular-nums'>
                                {cls.code}
                              </span>
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums',
                                  absentCount > 0
                                    ? 'border-danger/40 bg-raised text-danger'
                                    : 'border-success/40 bg-raised text-success'
                                )}
                              >
                                {absentCount > 0 ? (
                                  <XCircle className='h-3 w-3 shrink-0' strokeWidth={2} aria-hidden='true' />
                                ) : (
                                  <CheckCircle2 className='h-3 w-3 shrink-0' strokeWidth={2} aria-hidden='true' />
                                )}
                                <span>Vắng: {absentCount}</span>
                              </span>
                            </div>

                            <h3 className='text-sm font-semibold text-fg [overflow-wrap:anywhere]'>
                              {cls.name}
                            </h3>
                            <p className='text-xs text-fg-2 tabular-nums'>
                              {cls.semester} · {cls.academicYear}
                            </p>
                          </div>

                          <div className='space-y-1 text-xs text-fg-2'>
                            {cls.teacher ? (
                              <p className='flex items-center gap-1.5'>
                                <User className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                                <span className='truncate text-fg'>{cls.teacher.fullName}</span>
                              </p>
                            ) : null}
                            {slots.length > 0 ? (
                              <p className='flex items-start gap-1.5 tabular-nums'>
                                <Clock className='mt-0.5 h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                                <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>
                                  {slots.map(formatSlot).join(' · ')}
                                </span>
                              </p>
                            ) : null}
                          </div>

                          <div className='mt-auto flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5'>
                            <Button
                              variant='brand'
                              size='xs'
                              to={`/lop-cua-toi/${cls.id}`}
                              iconRight={ArrowRight}
                            >
                              Xem lớp
                            </Button>
                            <Button
                              variant='outline'
                              size='xs'
                              to={`/lop-cua-toi/${cls.id}?tab=attendance`}
                            >
                              Điểm danh
                            </Button>
                            <Button
                              variant='outline'
                              size='xs'
                              to={`/lop-cua-toi/${cls.id}?tab=results`}
                            >
                              Kết quả
                            </Button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section
              aria-label='Lịch học hôm nay'
              className='space-y-4 rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5 lg:col-span-5'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='min-w-0'>
                  <div className='flex items-center gap-2'>
                    <Calendar className='h-5 w-5 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
                    <h2 className='text-base font-semibold text-fg'>Lịch hôm nay</h2>
                  </div>
                  <p className='mt-0.5 text-xs text-fg-2 tabular-nums'>{formatDate(todayIso)}</p>
                </div>
                <Button variant='ghost' size='sm' to='/thoi-khoa-bieu' iconRight={ArrowRight}>
                  Lịch tuần
                </Button>
              </div>

              {todayItems.length === 0 ? (
                <div className='flex flex-col items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-8 text-center'>
                  <p className='text-sm font-medium text-fg'>Hôm nay bạn không có ca học nào</p>
                  <p className='text-xs text-fg-2'>
                    Mở thời khóa biểu tuần để xem các buổi học sắp tới.
                  </p>
                  <Button variant='outline' size='sm' icon={Calendar} to='/thoi-khoa-bieu'>
                    Xem thời khóa biểu
                  </Button>
                </div>
              ) : (
                <ul className='space-y-2.5'>
                  {todayItems.map((item, index) => (
                    <li key={`${item.classId}-${item.start}-${item.end}-${index}`}>
                      <Link
                        to={`/lop-cua-toi/${item.classId}`}
                        className='group flex items-start justify-between gap-3 rounded-xl border border-line bg-canvas p-3.5 motion-safe:transition-colors motion-safe:duration-150 hover:border-brand hover:bg-hover'
                      >
                        <div className='min-w-0 flex-1 space-y-1'>
                          <div className='flex flex-wrap items-center gap-2'>
                            <span className='inline-flex items-center gap-1 text-xs font-semibold text-brand tabular-nums'>
                              <Clock className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                              <span>
                                {item.start}–{item.end}
                              </span>
                            </span>
                            <span className='rounded-md border border-line bg-raised px-2 py-0.5 text-[11px] font-semibold text-fg tabular-nums'>
                              {item.code}
                            </span>
                          </div>
                          <p className='text-sm font-semibold text-fg [overflow-wrap:anywhere]'>
                            {item.name}
                          </p>
                        </div>
                        <ArrowUpRight
                          className='mt-0.5 h-4 w-4 shrink-0 text-fg-2 motion-safe:transition-colors motion-safe:duration-150 group-hover:text-brand'
                          strokeWidth={1.75}
                          aria-hidden='true'
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className='grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-12'>
            <section
              aria-label='Tóm tắt chuyên cần theo lớp'
              className='space-y-4 rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5 lg:col-span-5'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <ClipboardCheck className='h-5 w-5 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
                  <h2 className='text-base font-semibold text-fg'>Chuyên cần theo lớp</h2>
                </div>
                <span
                  className={cn(
                    'text-xs font-semibold tabular-nums',
                    totalAbsent > 0 ? 'text-danger' : 'text-success'
                  )}
                >
                  Tổng vắng: {totalAbsent}
                </span>
              </div>

              {classes.length === 0 ? (
                <p className='rounded-xl border border-line bg-canvas px-4 py-6 text-center text-sm text-fg-2'>
                  Chưa có lớp đang học để theo dõi chuyên cần.
                </p>
              ) : (
                <ul className='divide-y divide-line rounded-xl border border-line bg-canvas'>
                  {classes.map(cls => {
                    const absentCount = absentByClassId.get(cls.id) || 0;
                    return (
                      <li key={cls.id}>
                        <Link
                          to={`/lop-cua-toi/${cls.id}?tab=attendance`}
                          className='flex min-h-11 items-center justify-between gap-3 px-3.5 py-2.5 motion-safe:transition-colors motion-safe:duration-150 hover:bg-hover'
                        >
                          <div className='min-w-0 flex-1'>
                            <p className='text-xs font-semibold text-fg-2 tabular-nums'>{cls.code}</p>
                            <p className='truncate text-sm font-medium text-fg'>{cls.name}</p>
                          </div>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums',
                              absentCount > 0
                                ? 'border-danger/40 bg-raised text-danger'
                                : 'border-success/40 bg-raised text-success'
                            )}
                          >
                            {absentCount} buổi vắng
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section
              aria-label='Thông báo gần đây'
              className='space-y-4 rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5 lg:col-span-7'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <Bell className='h-5 w-5 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
                  <h2 className='text-base font-semibold text-fg'>Thông báo gần đây</h2>
                  {unreadCount > 0 ? (
                    <span className='inline-flex items-center rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-brand-fg tabular-nums'>
                      {unreadCount} chưa đọc
                    </span>
                  ) : null}
                </div>
                <Button variant='ghost' size='sm' to='/thong-bao' iconRight={ArrowRight}>
                  Xem tất cả
                </Button>
              </div>

              {notificationError ? (
                <div
                  role='alert'
                  className='flex items-start gap-2 rounded-xl border border-danger/50 bg-canvas px-3.5 py-2.5 text-xs font-medium text-danger'
                >
                  <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                  <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{notificationError}</span>
                </div>
              ) : null}

              <Feedback
                loading={notificationsQuery.isLoading}
                loadingText='Đang tải thông báo…'
                error={notificationsQuery.error}
                onRetry={() => notificationsQuery.refetch()}
              >
                {recentNotifications.length === 0 ? (
                  <div className='rounded-xl border border-line bg-canvas px-4 py-8 text-center'>
                    <p className='text-sm font-medium text-fg'>Chưa có thông báo nào</p>
                    <p className='mt-1 text-xs text-fg-2'>
                      Thông báo sẽ hiển thị khi giảng viên công bố hoặc cập nhật kết quả học tập.
                    </p>
                  </div>
                ) : (
                  <ul className='space-y-2.5'>
                    {recentNotifications.map(item => {
                      const isUnread = !item.readAt;
                      const isBusy = busyNotificationId === item.id;
                      const copy = getNotificationCopy(item);
                      const target = getNotificationTarget(item);

                      return (
                        <li
                          key={item.id}
                          className={cn(
                            'rounded-xl border bg-canvas p-3.5',
                            isUnread ? 'border-brand/50' : 'border-line'
                          )}
                        >
                          <div className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
                            <div className='min-w-0 flex-1 space-y-1'>
                              <div className='flex flex-wrap items-center gap-1.5'>
                                <span className='inline-flex items-center rounded-md border border-line bg-raised px-2 py-0.5 text-[11px] font-semibold text-fg'>
                                  {copy.badge}
                                </span>
                                <span className='inline-flex items-center rounded-md border border-line bg-raised px-2 py-0.5 text-[11px] font-semibold text-fg tabular-nums'>
                                  {item.classCode}
                                </span>
                                {isUnread ? (
                                  <span className='inline-flex items-center rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-brand-fg'>
                                    Chưa đọc
                                  </span>
                                ) : null}
                              </div>
                              <p className='text-sm font-semibold text-fg [overflow-wrap:anywhere]'>
                                {item.className}
                              </p>
                              <p className='text-xs text-fg-2 [overflow-wrap:anywhere]'>{copy.summary}</p>
                              <p className='text-[11px] text-fg-2 tabular-nums'>
                                {formatNotificationTime(item.createdAt)}
                              </p>
                            </div>

                            <div className='flex shrink-0 items-center'>
                              {target ? (
                                <Button
                                  type='button'
                                  variant='brand'
                                  size='xs'
                                  iconRight={ArrowRight}
                                  loading={isBusy}
                                  disabled={isBusy}
                                  onClick={() => void handleOpenNotification(item)}
                                >
                                  Xem kết quả
                                </Button>
                              ) : (
                                <span className='inline-flex items-center gap-1 text-xs text-fg-2'>
                                  <Lock className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                                  <span>Không còn quyền mở lớp này</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Feedback>
            </section>
          </div>
        </div>
      </Feedback>
    </div>
  );
}
