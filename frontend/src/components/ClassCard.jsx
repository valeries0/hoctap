import { useEffect, useId, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { cn } from '../lib/cn';
import Button from './ui/Button';

const SEMESTER_STRIPS = [
  'bg-brand',
  'bg-emerald-600 dark:bg-emerald-400',
  'bg-amber-600 dark:bg-amber-400',
  'bg-violet-600 dark:bg-violet-400',
  'bg-cyan-600 dark:bg-cyan-400',
  'bg-rose-600 dark:bg-rose-400',
];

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

function getSemesterStrip(academicYear, semester) {
  const key = `${academicYear || ''}|${semester || ''}`;
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SEMESTER_STRIPS[hash % SEMESTER_STRIPS.length];
}

function formatDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatWeekday(weekday) {
  return WEEKDAYS[weekday] || `Thứ ${weekday}`;
}

function formatSlot(slot) {
  if (!slot) return '';
  return `${formatWeekday(slot.weekday)} ${slot.start}–${slot.end}`;
}

function getStudentBlockReason(item, isFull) {
  if (!item.isOpen) {
    return 'Lớp hiện đang đóng đăng ký.';
  }
  if (isFull) {
    return `Lớp đã đủ sĩ số (${item.enrolledCount}/${item.capacity}).`;
  }
  if (item.conflict) {
    const { code, weekday, start, end } = item.conflict;
    return `Trùng lịch với ${code}, ${formatWeekday(weekday)} ${start}–${end}`;
  }
  return null;
}

export default function ClassCard({
  item,
  onEnroll,
  onWithdraw,
  busy = false,
  detailTo,
  error = null,
  className,
}) {
  const { user } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const reasonId = useId();
  const progressId = useId();

  const role = user?.role;
  const isStudent = role === 'STUDENT';
  const isTeacher = role === 'TEACHER';
  const isAdmin = role === 'ADMIN';
  const isEnrolled = Boolean(isStudent && item?.enrolled);
  const canWithdraw = Boolean(isStudent && isEnrolled && item?.isOpen && onWithdraw);
  const isConfirmOpen = confirmOpen && canWithdraw;

  useEffect(() => {
    if (confirmOpen && !canWithdraw) {
      setConfirmOpen(false);
    }
  }, [confirmOpen, canWithdraw]);

  if (!item) return null;

  const enrolledCount = Number(item.enrolledCount) || 0;
  const capacity = Number(item.capacity) || 0;
  const isFull = capacity > 0 && enrolledCount >= capacity;
  const fillPercent = capacity > 0 ? Math.min(100, Math.round((enrolledCount / capacity) * 100)) : 0;
  const stripClass = getSemesterStrip(item.academicYear, item.semester);

  const slots = Array.isArray(item.slots) ? item.slots : [];
  const dateRange =
    item.startsOn && item.endsOn
      ? `${formatDate(item.startsOn)} – ${formatDate(item.endsOn)}`
      : '';

  const blockReason =
    isStudent && !isEnrolled
      ? getStudentBlockReason(item, isFull)
      : isStudent && isEnrolled && !item.isOpen
        ? 'Lớp đã đóng đăng ký, không thể rút lớp.'
        : null;

  const resolvedDetailTo = isStudent
    ? (detailTo !== undefined ? detailTo : `/lop-cua-toi/${item.id}`)
    : isTeacher
      ? (detailTo !== undefined ? detailTo : `/giang-day/lop/${item.id}`)
      : null;

  const progressBarColor = isFull
    ? 'bg-danger'
    : fillPercent >= 85
      ? 'bg-warning'
      : 'bg-brand';

  const publicationLabel = item.publicationState ? PUBLICATION_LABELS[item.publicationState] : null;
  const hasFooter = Boolean(blockReason || error || isStudent || (isTeacher && resolvedDetailTo));

  async function handleConfirmWithdraw() {
    if (!onWithdraw || busy || !item.isOpen || !isEnrolled) {
      setConfirmOpen(false);
      return;
    }
    setConfirmOpen(false);
    await onWithdraw(item);
  }

  return (
    <article
      className={cn(
        'flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-line bg-raised shadow-[var(--shadow-card)]',
        className
      )}
    >
      <div className={cn('h-1.5 w-full shrink-0', stripClass)} aria-hidden='true' />

      <div className='flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-5'>
        <div className='min-w-0 space-y-2'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='flex min-w-0 flex-wrap items-center gap-2'>
              <span className='inline-flex max-w-full items-center rounded-lg border border-line bg-canvas px-2.5 py-0.5 text-xs font-semibold tracking-wide text-fg tabular-nums [overflow-wrap:anywhere]'>
                {item.code}
              </span>
              <span className='text-[13px] leading-[18px] text-fg-2 tabular-nums [overflow-wrap:anywhere]'>
                {item.semester} · {item.academicYear} · {item.credits} tín chỉ
              </span>
            </div>

            <div className='flex flex-wrap items-center gap-1.5'>
              {isStudent && isEnrolled ? (
                <span className='inline-flex items-center gap-1 rounded-full border border-brand/40 bg-hover px-2.5 py-0.5 text-xs font-medium text-fg'>
                  <UserCheck className='h-3.5 w-3.5 shrink-0 text-brand' strokeWidth={2} aria-hidden='true' />
                  <span>Đang học</span>
                </span>
              ) : null}
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                  item.isOpen
                    ? 'border-success/40 bg-raised text-success'
                    : 'border-line-2 bg-canvas text-fg-2'
                )}
              >
                {item.isOpen ? (
                  <CheckCircle2 className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
                ) : (
                  <Lock className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
                )}
                <span>{item.isOpen ? 'Đang mở' : 'Đã đóng'}</span>
              </span>
            </div>
          </div>

          <h3 className='min-w-0 text-base leading-snug font-semibold text-fg [overflow-wrap:anywhere]'>
            {item.name}
          </h3>

          {(isTeacher || isAdmin) && publicationLabel ? (
            <p className='text-[13px] leading-[18px] text-fg-2'>
              Trạng thái điểm: <span className='font-medium text-fg'>{publicationLabel}</span>
            </p>
          ) : null}
        </div>

        <dl className='space-y-2 text-sm text-fg-2'>
          {item.department && (
            <div className='flex flex-wrap gap-1 text-xs'>
              <dt>Bộ môn phụ trách</dt>
              <dd className='font-medium text-fg [overflow-wrap:anywhere]'>{item.department.name}</dd>
            </div>
          )}
          {item.teacher ? (
            <div className='flex items-start gap-2'>
              <User className='mt-0.5 h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
              <div className='min-w-0 flex-1'>
                <dt className='sr-only'>Giảng viên</dt>
                <dd className='text-fg [overflow-wrap:anywhere]'>
                  {item.teacher.fullName}
                  {item.teacher.code ? (
                    <span className='ml-1.5 text-[13px] text-fg-2 tabular-nums'>({item.teacher.code})</span>
                  ) : null}
                </dd>
              </div>
            </div>
          ) : null}

          <div className='flex items-start gap-2'>
            <Clock className='mt-0.5 h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
            <div className='min-w-0 flex-1'>
              <dt className='sr-only'>Lịch học</dt>
              <dd className='space-y-0.5 tabular-nums'>
                {slots.length > 0 ? (
                  slots.map((slot, index) => (
                    <div key={`${slot.weekday}-${slot.start}-${slot.end}-${index}`} className='text-fg'>
                      {formatSlot(slot)}
                    </div>
                  ))
                ) : (
                  <span>Chưa có ca học</span>
                )}
              </dd>
            </div>
          </div>

          {dateRange ? (
            <div className='flex items-start gap-2'>
              <Calendar className='mt-0.5 h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
              <div className='min-w-0 flex-1'>
                <dt className='sr-only'>Khoảng ngày học</dt>
                <dd className='text-[13px] leading-[18px] tabular-nums'>{dateRange}</dd>
              </div>
            </div>
          ) : null}
        </dl>

        <div className='space-y-1.5'>
          <div className='flex items-center justify-between text-[13px] leading-[18px]'>
            <span id={progressId} className='font-medium text-fg-2'>
              Sĩ số
            </span>
            <span className={cn('font-semibold tabular-nums', isFull ? 'text-danger' : 'text-fg')}>
              {enrolledCount}/{capacity}
            </span>
          </div>
          <div
            role='progressbar'
            aria-labelledby={progressId}
            aria-valuenow={enrolledCount}
            aria-valuemin={0}
            aria-valuemax={capacity}
            className='h-2 w-full overflow-hidden rounded-full bg-line'
          >
            <div
              className={cn('h-full rounded-full transition-[width] duration-150', progressBarColor)}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>

        {hasFooter ? (
          <div className='mt-auto space-y-2.5 pt-1'>
            {blockReason ? (
              <p
                id={reasonId}
                className='flex items-start gap-2 rounded-xl border border-warning/40 bg-canvas px-3 py-2 text-[13px] leading-[18px] font-medium text-warning-fg'
              >
                <AlertTriangle
                  className='mt-0.5 h-4 w-4 shrink-0 text-warning'
                  strokeWidth={1.75}
                  aria-hidden='true'
                />
                <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{blockReason}</span>
              </p>
            ) : null}

            {error ? (
              <p
                role='alert'
                className='flex items-start gap-2 rounded-xl border border-danger/40 bg-canvas px-3 py-2 text-[13px] leading-[18px] font-medium text-danger'
              >
                <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{error}</span>
              </p>
            ) : null}

            {isStudent ? (
              isEnrolled ? (
                <div className='flex flex-wrap items-center gap-2'>
                  {resolvedDetailTo ? (
                    <Button variant='brand' size='md' to={resolvedDetailTo} iconRight={ArrowRight} className='flex-1'>
                      Xem lớp
                    </Button>
                  ) : null}
                  {onWithdraw ? (
                    <Dialog.Root
                      open={isConfirmOpen}
                      onOpenChange={nextOpen => setConfirmOpen(nextOpen && canWithdraw)}
                    >
                      <Dialog.Trigger asChild>
                        <Button
                          variant='outline'
                          size='md'
                          icon={UserMinus}
                          disabled={!canWithdraw || busy}
                          loading={busy}
                          aria-describedby={blockReason ? reasonId : undefined}
                        >
                          Rút lớp
                        </Button>
                      </Dialog.Trigger>
                      <Dialog.Portal>
                        <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
                        <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
                          <div className='flex items-start justify-between gap-3'>
                            <Dialog.Title className='min-w-0 flex-1 text-lg font-semibold text-fg [overflow-wrap:anywhere]'>
                              Xác nhận rút lớp {item.code}
                            </Dialog.Title>
                            <Dialog.Close asChild>
                              <Button variant='ghost' size='icon' icon={X} aria-label='Đóng hộp thoại' />
                            </Dialog.Close>
                          </div>
                          <Dialog.Description className='mt-2 text-sm text-fg-2 [overflow-wrap:anywhere]'>
                            Bạn muốn rút khỏi lớp{' '}
                            <span className='font-medium text-fg [overflow-wrap:anywhere]'>{item.name}</span>? Lịch sử
                            điểm danh và kết quả đã công bố của bạn vẫn được bảo lưu nếu bạn đăng ký lại khi lớp còn mở.
                          </Dialog.Description>
                          <div className='mt-6 flex flex-wrap justify-end gap-2'>
                            <Dialog.Close asChild>
                              <Button variant='outline' size='md' disabled={busy}>
                                Hủy
                              </Button>
                            </Dialog.Close>
                            <Button
                              variant='danger'
                              size='md'
                              icon={UserMinus}
                              disabled={!canWithdraw || busy}
                              loading={busy}
                              onClick={handleConfirmWithdraw}
                            >
                              Xác nhận rút lớp
                            </Button>
                          </div>
                        </Dialog.Content>
                      </Dialog.Portal>
                    </Dialog.Root>
                  ) : null}
                </div>
              ) : (
                <Button
                  variant='brand'
                  size='md'
                  icon={UserPlus}
                  disabled={Boolean(blockReason) || busy || !onEnroll}
                  loading={busy}
                  onClick={() => onEnroll?.(item)}
                  aria-describedby={blockReason ? reasonId : undefined}
                  className='w-full'
                >
                  Đăng ký lớp
                </Button>
              )
            ) : isTeacher && resolvedDetailTo ? (
              <Button variant='brand' size='md' to={resolvedDetailTo} iconRight={ArrowRight} className='w-full'>
                Quản lý lớp
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
