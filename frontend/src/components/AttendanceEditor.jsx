import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  CheckCircle2,
  FileCheck2,
  FilterX,
  Loader2,
  MinusCircle,
  RotateCcw,
  Save,
  Search,
  XCircle,
} from 'lucide-react';
import { formatDate, formatWeekday, MAX_SEARCH_LENGTH } from '../lib/classes';
import { cn } from '../lib/cn';
import Button from './ui/Button';
import Feedback from './ui/Feedback';

export const ATTENDANCE_STATUS_OPTIONS = [
  {
    value: 'PRESENT',
    label: 'Có mặt',
    shortLabel: 'Có mặt',
    icon: CheckCircle2,
    activeClass: 'border-2 border-success bg-raised text-success shadow-[var(--shadow-card)]',
    badgeClass: 'border-success/40 bg-raised text-success',
  },
  {
    value: 'ABSENT',
    label: 'Vắng',
    shortLabel: 'Vắng',
    icon: XCircle,
    activeClass: 'border-2 border-danger bg-raised text-danger shadow-[var(--shadow-card)]',
    badgeClass: 'border-danger/40 bg-raised text-danger',
  },
  {
    value: 'EXCUSED',
    label: 'Có phép',
    shortLabel: 'Có phép',
    icon: FileCheck2,
    activeClass: 'border-2 border-warning bg-raised text-warning-fg shadow-[var(--shadow-card)]',
    badgeClass: 'border-warning/40 bg-raised text-warning-fg',
  },
];

const FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'UNMARKED', label: 'Chưa ghi nhận' },
  { value: 'PRESENT', label: 'Có mặt' },
  { value: 'ABSENT', label: 'Vắng' },
  { value: 'EXCUSED', label: 'Có phép' },
];

const SKELETON_ROWS = [0, 1, 2, 3, 4];

function normalizeText(value) {
  return String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('vi');
}

export function weekdayFromDateString(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const time = Date.parse(`${dateStr}T00:00:00.000Z`);
  if (!Number.isFinite(time)) return null;
  return new Date(time).getUTCDay() || 7;
}

export function formatSessionLabel(dateStr) {
  if (!dateStr) return '—';
  const weekday = weekdayFromDateString(dateStr);
  const formattedDate = formatDate(dateStr);
  return weekday ? `${formatWeekday(weekday)}, ${formattedDate}` : formattedDate;
}

function StatusRadioGroup({
  enrollmentId,
  studentName,
  studentCode,
  sessionDateLabel,
  currentStatus,
  disabled,
  hasUnsavedChanges,
  onSelect,
  onSave,
  onDiscard,
}) {
  const buttonRefs = useRef([]);
  const selectedIndex = ATTENDANCE_STATUS_OPTIONS.findIndex(option => option.value === currentStatus);
  const tabStopIndex = selectedIndex >= 0 ? selectedIndex : 0;

  function createKeyHandler(index, optionValue) {
    return event => {
      if (event.key === 'Escape') {
        if (hasUnsavedChanges) {
          event.preventDefault();
          event.stopPropagation();
          onDiscard();
        }
        return;
      }
      if (disabled) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIndex = (index + 1) % ATTENDANCE_STATUS_OPTIONS.length;
        buttonRefs.current[nextIndex]?.focus();
        onSelect(enrollmentId, ATTENDANCE_STATUS_OPTIONS[nextIndex].value);
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        const prevIndex = (index + ATTENDANCE_STATUS_OPTIONS.length - 1) % ATTENDANCE_STATUS_OPTIONS.length;
        buttonRefs.current[prevIndex]?.focus();
        onSelect(enrollmentId, ATTENDANCE_STATUS_OPTIONS[prevIndex].value);
        return;
      }
      if (event.key === 'Home') {
        event.preventDefault();
        buttonRefs.current[0]?.focus();
        onSelect(enrollmentId, ATTENDANCE_STATUS_OPTIONS[0].value);
        return;
      }
      if (event.key === 'End') {
        event.preventDefault();
        const lastIndex = ATTENDANCE_STATUS_OPTIONS.length - 1;
        buttonRefs.current[lastIndex]?.focus();
        onSelect(enrollmentId, ATTENDANCE_STATUS_OPTIONS[lastIndex].value);
        return;
      }
      if (event.key === ' ') {
        event.preventDefault();
        onSelect(enrollmentId, optionValue);
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        if (currentStatus !== optionValue) {
          onSave({ enrollmentId, status: optionValue });
        } else {
          onSave();
        }
      }
    };
  }

  return (
    <div
      role='radiogroup'
      aria-label={`Điểm danh cho ${studentName} (${studentCode}) buổi ${sessionDateLabel}`}
      className='grid grid-cols-3 gap-1.5 sm:inline-flex sm:flex-wrap sm:items-center'
    >
      {ATTENDANCE_STATUS_OPTIONS.map((option, index) => {
        const Icon = option.icon;
        const checked = currentStatus === option.value;
        const isTabStop = !disabled && index === tabStopIndex;
        return (
          <button
            key={option.value}
            ref={el => {
              buttonRefs.current[index] = el;
            }}
            type='button'
            role='radio'
            aria-checked={checked}
            aria-label={`${option.label} — ${studentName} (${studentCode}) buổi ${sessionDateLabel}`}
            tabIndex={isTabStop ? 0 : -1}
            disabled={disabled}
            onClick={() => onSelect(enrollmentId, option.value)}
            onKeyDown={createKeyHandler(index, option.value)}
            className={cn(
              'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors duration-150 sm:text-[13px]',
              checked
                ? option.activeClass
                : 'border border-line-2 bg-canvas text-fg-2 hover:bg-hover hover:text-fg',
              disabled && 'cursor-not-allowed opacity-60'
            )}
          >
            <Icon className='h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
            <span>{option.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

function AttendanceLoadingSkeleton() {
  return (
    <div
      role='status'
      aria-live='polite'
      className='space-y-4'
    >
      <div className='rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'>
        <div className='flex items-center gap-3 text-sm font-medium text-fg-2'>
          <Loader2
            className='h-5 w-5 shrink-0 text-brand motion-safe:animate-spin'
            strokeWidth={1.75}
            aria-hidden='true'
          />
          <span>Đang tải danh sách điểm danh buổi học…</span>
        </div>
        <div className='mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4' aria-hidden='true'>
          {[0, 1, 2, 3].map(item => (
            <div key={item} className='rounded-xl border border-line bg-canvas p-3'>
              <div className='h-3 w-16 rounded bg-line/70 motion-safe:animate-pulse' />
              <div className='mt-2 h-6 w-10 rounded bg-line/80 motion-safe:animate-pulse' />
            </div>
          ))}
        </div>
      </div>

      <ul className='space-y-3 md:hidden' aria-hidden='true'>
        {SKELETON_ROWS.map(item => (
          <li
            key={item}
            className='rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
          >
            <div className='flex items-center justify-between gap-3'>
              <div className='space-y-2'>
                <div className='h-3.5 w-24 rounded bg-line/70 motion-safe:animate-pulse' />
                <div className='h-4 w-40 rounded bg-line/80 motion-safe:animate-pulse' />
              </div>
              <div className='h-5 w-20 rounded-full bg-line/70 motion-safe:animate-pulse' />
            </div>
            <div className='mt-3 grid grid-cols-3 gap-1.5'>
              <div className='h-11 rounded-xl bg-line/60 motion-safe:animate-pulse' />
              <div className='h-11 rounded-xl bg-line/60 motion-safe:animate-pulse' />
              <div className='h-11 rounded-xl bg-line/60 motion-safe:animate-pulse' />
            </div>
          </li>
        ))}
      </ul>

      <div
        className='hidden overflow-hidden rounded-[16px] border border-line bg-raised shadow-[var(--shadow-card)] md:block'
        aria-hidden='true'
      >
        <div className='border-b border-line bg-canvas px-4 py-3'>
          <div className='h-4 w-56 rounded bg-line/70 motion-safe:animate-pulse' />
        </div>
        <div className='divide-y divide-line'>
          {SKELETON_ROWS.map(item => (
            <div key={item} className='flex items-center justify-between gap-4 px-4 py-3.5'>
              <div className='flex items-center gap-4'>
                <div className='h-4 w-8 rounded bg-line/60 motion-safe:animate-pulse' />
                <div className='h-4 w-24 rounded bg-line/70 motion-safe:animate-pulse' />
                <div className='h-4 w-44 rounded bg-line/80 motion-safe:animate-pulse' />
              </div>
              <div className='flex items-center gap-2'>
                <div className='h-11 w-24 rounded-xl bg-line/60 motion-safe:animate-pulse' />
                <div className='h-11 w-20 rounded-xl bg-line/60 motion-safe:animate-pulse' />
                <div className='h-11 w-24 rounded-xl bg-line/60 motion-safe:animate-pulse' />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AttendanceEditor({
  session,
  rows = [],
  draft = {},
  loading = false,
  fetching = false,
  error = null,
  onRetry,
  saving = false,
  staleConflict = false,
  onChangeStatus,
  onMarkUnmarkedPresent,
  onSave,
  onDiscard,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const searchId = useId();

  useEffect(() => {
    setSearchQuery('');
    setStatusFilter('all');
  }, [session?.id]);

  const dirtyIds = useMemo(() => new Set(Object.keys(draft)), [draft]);
  const dirtyCount = dirtyIds.size;
  const hasUnsavedChanges = dirtyCount > 0;
  const sessionDateLabel = formatSessionLabel(session?.date);

  const counts = useMemo(() => {
    const summary = { all: rows.length, PRESENT: 0, ABSENT: 0, EXCUSED: 0, UNMARKED: 0 };
    for (const row of rows) {
      const effective = draft[row.enrollmentId] ?? row.status;
      if (effective === 'PRESENT') summary.PRESENT += 1;
      else if (effective === 'ABSENT') summary.ABSENT += 1;
      else if (effective === 'EXCUSED') summary.EXCUSED += 1;
      else summary.UNMARKED += 1;
    }
    return summary;
  }, [rows, draft]);

  const filteredRows = useMemo(() => {
    const keyword = normalizeText(searchQuery);
    return rows.filter(row => {
      const effective = draft[row.enrollmentId] ?? row.status;
      if (statusFilter === 'UNMARKED' && effective !== null) return false;
      if (statusFilter !== 'all' && statusFilter !== 'UNMARKED' && effective !== statusFilter) return false;
      if (!keyword) return true;
      const code = normalizeText(row.student?.code);
      const fullName = normalizeText(row.student?.fullName);
      return code.includes(keyword) || fullName.includes(keyword);
    });
  }, [rows, draft, searchQuery, statusFilter]);

  const hasFilters = statusFilter !== 'all' || searchQuery.trim().length > 0;
  const controlsDisabled = saving || staleConflict;

  function clearFilters() {
    setSearchQuery('');
    setStatusFilter('all');
  }

  function handleContainerKeyDown(event) {
    if (event.key !== 'Escape' || !hasUnsavedChanges) return;
    const tagName = event.target?.tagName;
    if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
      return;
    }
    event.preventDefault();
    onDiscard();
  }

  function handleSearchKeyDown(event) {
    if (event.key !== 'Escape') return;
    if (searchQuery) {
      event.preventDefault();
      event.stopPropagation();
      setSearchQuery('');
      return;
    }
    if (hasUnsavedChanges) {
      event.preventDefault();
      event.stopPropagation();
      onDiscard();
    }
  }

  if (loading) {
    return <AttendanceLoadingSkeleton />;
  }

  if (error) {
    return <Feedback error={error} onRetry={onRetry} />;
  }

  if (!session) {
    return null;
  }

  return (
    <div className='space-y-4' onKeyDown={handleContainerKeyDown}>
      <div className='rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'>
        <div className='flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between'>
          <div className='min-w-0 space-y-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <h3 className='text-base font-semibold text-fg tabular-nums'>
                Buổi học: {sessionDateLabel}
              </h3>
              <span className='inline-flex items-center rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs font-medium text-fg-2 tabular-nums'>
                Phiên bản {session.version}
              </span>
              {fetching ? (
                <span className='inline-flex items-center gap-1.5 text-xs font-medium text-fg-2'>
                  <Loader2 className='h-3.5 w-3.5 text-brand motion-safe:animate-spin' aria-hidden='true' />
                  <span>Đang cập nhật…</span>
                </span>
              ) : null}
            </div>
            <p className='text-[13px] leading-[18px] text-fg-2'>
              Dùng phím mũi tên hoặc Space để chọn trạng thái, Enter để lưu nhanh, Escape để hủy thay đổi chưa lưu.
            </p>
          </div>

          {rows.length > 0 ? (
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                icon={CheckCheck}
                disabled={controlsDisabled || counts.UNMARKED === 0}
                onClick={onMarkUnmarkedPresent}
              >
                Đánh dấu chưa ghi là Có mặt ({counts.UNMARKED})
              </Button>
            </div>
          ) : null}
        </div>

        <div className='mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
          <div className='rounded-xl border border-line bg-canvas px-3 py-2.5'>
            <p className='flex items-center gap-1.5 text-xs font-medium text-fg-2'>
              <CheckCircle2 className='h-4 w-4 shrink-0 text-success' strokeWidth={1.75} aria-hidden='true' />
              <span>Có mặt</span>
            </p>
            <p className='mt-1 text-lg font-bold text-success tabular-nums'>{counts.PRESENT}</p>
          </div>
          <div className='rounded-xl border border-line bg-canvas px-3 py-2.5'>
            <p className='flex items-center gap-1.5 text-xs font-medium text-fg-2'>
              <XCircle className='h-4 w-4 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
              <span>Vắng</span>
            </p>
            <p className='mt-1 text-lg font-bold text-danger tabular-nums'>{counts.ABSENT}</p>
          </div>
          <div className='rounded-xl border border-line bg-canvas px-3 py-2.5'>
            <p className='flex items-center gap-1.5 text-xs font-medium text-fg-2'>
              <FileCheck2 className='h-4 w-4 shrink-0 text-warning' strokeWidth={1.75} aria-hidden='true' />
              <span>Có phép</span>
            </p>
            <p className='mt-1 text-lg font-bold text-warning-fg tabular-nums'>{counts.EXCUSED}</p>
          </div>
          <div className='rounded-xl border border-line bg-canvas px-3 py-2.5'>
            <p className='flex items-center gap-1.5 text-xs font-medium text-fg-2'>
              <MinusCircle className='h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
              <span>Chưa ghi nhận</span>
            </p>
            <p className='mt-1 text-lg font-bold text-fg tabular-nums'>{counts.UNMARKED}</p>
          </div>
        </div>

        {rows.length > 0 ? (
          <div className='mt-4 flex flex-col gap-3 border-t border-line pt-4 lg:flex-row lg:items-center lg:justify-between'>
            <div className='relative min-w-0 flex-1 lg:max-w-xs'>
              <label htmlFor={searchId} className='sr-only'>
                Tìm sinh viên theo mã số hoặc họ tên
              </label>
              <Search
                className='pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-2'
                strokeWidth={1.75}
                aria-hidden='true'
              />
              <input
                id={searchId}
                type='search'
                maxLength={MAX_SEARCH_LENGTH}
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder='Tìm mã số hoặc họ tên…'
                className='min-h-11 w-full min-w-0 rounded-[10px] border border-line-2 bg-canvas py-2 pr-3 pl-9 text-sm text-fg placeholder:text-fg-2 focus:border-brand'
              />
            </div>

            <div className='flex flex-wrap items-center gap-1.5' role='group' aria-label='Lọc theo trạng thái điểm danh'>
              {FILTER_OPTIONS.map(option => {
                const active = statusFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type='button'
                    aria-pressed={active}
                    onClick={() => setStatusFilter(option.value)}
                    className={cn(
                      'inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors duration-150',
                      active
                        ? 'border-brand bg-brand text-brand-fg'
                        : 'border-line-2 bg-canvas text-fg hover:bg-hover'
                    )}
                  >
                    <span>{option.label}</span>
                    <span className='tabular-nums'>({counts[option.value]})</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <Feedback
          empty={{
            title: 'Chưa có sinh viên đang học trong lớp',
            description: 'Chỉ sinh viên đang đăng ký học mới xuất hiện trong bảng điểm danh của buổi học này.',
          }}
        />
      ) : filteredRows.length === 0 ? (
        <Feedback
          empty={{
            title: 'Không tìm thấy sinh viên phù hợp',
            description: 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái điểm danh.',
            action: (
              <Button type='button' variant='outline' size='md' icon={FilterX} onClick={clearFilters}>
                Xóa bộ lọc
              </Button>
            ),
          }}
        />
      ) : (
        <div className='space-y-3'>
          <div className='flex flex-wrap items-center justify-between gap-2 text-sm text-fg-2'>
            <p className='tabular-nums'>
              Hiển thị <span className='font-semibold text-fg'>{filteredRows.length}</span> trên{' '}
              <span className='font-semibold text-fg'>{rows.length}</span> sinh viên đang học
            </p>
            {hasFilters ? (
              <Button type='button' variant='ghost' size='sm' icon={FilterX} onClick={clearFilters}>
                Xóa bộ lọc
              </Button>
            ) : null}
          </div>

          <ul className='space-y-3 md:hidden'>
            {filteredRows.map((row, index) => {
              const currentStatus = draft[row.enrollmentId] ?? row.status;
              const isDirty = dirtyIds.has(row.enrollmentId);
              const studentCode = row.student?.code || '—';
              const studentName = row.student?.fullName || '—';
              return (
                <li
                  key={row.enrollmentId}
                  className={cn(
                    'rounded-[16px] border bg-raised p-4 shadow-[var(--shadow-card)]',
                    isDirty ? 'border-brand' : 'border-line'
                  )}
                >
                  <div className='flex flex-wrap items-start justify-between gap-2'>
                    <div className='min-w-0 flex-1'>
                      <p className='text-xs font-semibold text-fg-2 tabular-nums'>
                        #{index + 1} · {studentCode}
                      </p>
                      <p className='mt-0.5 text-base font-semibold text-fg [overflow-wrap:anywhere]'>
                        {studentName}
                      </p>
                    </div>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      {isDirty ? (
                        <span className='inline-flex items-center rounded-full border border-brand/40 bg-hover px-2 py-0.5 text-xs font-medium text-fg'>
                          Chưa lưu
                        </span>
                      ) : currentStatus === null ? (
                        <span className='inline-flex items-center gap-1 rounded-full border border-line-2 bg-canvas px-2 py-0.5 text-xs font-medium text-fg-2'>
                          <MinusCircle className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                          <span>Chưa ghi nhận</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className='mt-3 border-t border-line pt-3'>
                    <StatusRadioGroup
                      enrollmentId={row.enrollmentId}
                      studentName={studentName}
                      studentCode={studentCode}
                      sessionDateLabel={sessionDateLabel}
                      currentStatus={currentStatus}
                      disabled={controlsDisabled}
                      hasUnsavedChanges={hasUnsavedChanges}
                      onSelect={onChangeStatus}
                      onSave={onSave}
                      onDiscard={onDiscard}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <div
            tabIndex={0}
            role='region'
            aria-label={`Bảng điểm danh buổi ${sessionDateLabel}`}
            className='hidden overflow-x-auto rounded-[16px] border border-line bg-raised shadow-[var(--shadow-card)] md:block'
          >
            <table className='w-full min-w-[680px] border-collapse text-left'>
              <thead className='sticky top-0 z-10 border-b border-line bg-canvas text-xs font-semibold text-fg-2'>
                <tr>
                  <th scope='col' className='w-14 px-4 py-3 text-right'>
                    STT
                  </th>
                  <th scope='col' className='w-36 px-4 py-3'>
                    Mã sinh viên
                  </th>
                  <th scope='col' className='px-4 py-3'>
                    Họ và tên
                  </th>
                  <th scope='col' className='w-[360px] px-4 py-3'>
                    Trạng thái điểm danh
                  </th>
                </tr>
              </thead>
              <tbody className='divide-y divide-line'>
                {filteredRows.map((row, index) => {
                  const currentStatus = draft[row.enrollmentId] ?? row.status;
                  const isDirty = dirtyIds.has(row.enrollmentId);
                  const studentCode = row.student?.code || '—';
                  const studentName = row.student?.fullName || '—';
                  return (
                    <tr
                      key={row.enrollmentId}
                      className={cn(
                        'transition-colors duration-150 hover:bg-hover',
                        isDirty && 'bg-hover/60'
                      )}
                    >
                      <td className='px-4 py-3 text-right text-fg-2 tabular-nums'>{index + 1}</td>
                      <td className='px-4 py-3 font-semibold text-fg tabular-nums'>{studentCode}</td>
                      <td className='px-4 py-3'>
                        <div className='flex flex-wrap items-center gap-2'>
                          <span className='font-medium text-fg [overflow-wrap:anywhere]'>{studentName}</span>
                          {isDirty ? (
                            <span className='inline-flex items-center rounded-full border border-brand/40 bg-raised px-2 py-0.5 text-xs font-medium text-fg'>
                              Chưa lưu
                            </span>
                          ) : currentStatus === null ? (
                            <span className='inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-fg-2'>
                              <MinusCircle className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                              <span>Chưa ghi nhận</span>
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className='px-4 py-3'>
                        <StatusRadioGroup
                          enrollmentId={row.enrollmentId}
                          studentName={studentName}
                          studentCode={studentCode}
                          sessionDateLabel={sessionDateLabel}
                          currentStatus={currentStatus}
                          disabled={controlsDisabled}
                          hasUnsavedChanges={hasUnsavedChanges}
                          onSelect={onChangeStatus}
                          onSave={onSave}
                          onDiscard={onDiscard}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rows.length > 0 ? (
        <div
          className={cn(
            'sticky bottom-20 z-20 rounded-[16px] border p-3.5 shadow-[var(--shadow-card)] md:bottom-4 sm:p-4',
            hasUnsavedChanges
              ? 'border-brand bg-raised'
              : 'border-line bg-raised/95 backdrop-blur-xs'
          )}
        >
          <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
            <div className='flex items-center gap-2 text-sm' aria-live='polite'>
              {hasUnsavedChanges ? (
                <>
                  <span className='inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-brand' aria-hidden='true' />
                  <span className='font-medium text-fg tabular-nums'>
                    Có <strong>{dirtyCount}</strong> thay đổi chưa lưu
                  </span>
                </>
              ) : (
                <>
                  <Check className='h-4 w-4 shrink-0 text-success' strokeWidth={2} aria-hidden='true' />
                  <span className='text-fg-2'>Tất cả thay đổi của buổi học đã được đồng bộ.</span>
                </>
              )}
            </div>

            <div className='flex flex-wrap items-center justify-end gap-2'>
              <Button
                type='button'
                variant='outline'
                size='md'
                icon={RotateCcw}
                disabled={!hasUnsavedChanges || saving}
                onClick={onDiscard}
              >
                Hủy thay đổi
              </Button>
              <Button
                type='button'
                variant='brand'
                size='md'
                icon={Save}
                loading={saving}
                disabled={!hasUnsavedChanges || saving || staleConflict}
                onClick={() => onSave()}
              >
                Lưu điểm danh
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
