import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  FilterX,
  List,
  Search,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import Button from '../components/ui/Button';
import Feedback from '../components/ui/Feedback';
import { get } from '../lib/api';
import { formatDate } from '../lib/classes';
import { cn } from '../lib/cn';

const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_RE = /^(\d{4})-(\d{4})$/;

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const WEEKDAYS = [
  { weekday: 1, short: 'T2', label: 'Thứ 2' },
  { weekday: 2, short: 'T3', label: 'Thứ 3' },
  { weekday: 3, short: 'T4', label: 'Thứ 4' },
  { weekday: 4, short: 'T5', label: 'Thứ 5' },
  { weekday: 5, short: 'T6', label: 'Thứ 6' },
  { weekday: 6, short: 'T7', label: 'Thứ 7' },
  { weekday: 7, short: 'CN', label: 'Chủ nhật' },
];

const CLASS_ACCENTS = [
  'border-l-brand',
  'border-l-emerald-600 dark:border-l-emerald-400',
  'border-l-amber-600 dark:border-l-amber-400',
  'border-l-violet-600 dark:border-l-violet-400',
  'border-l-cyan-600 dark:border-l-cyan-400',
  'border-l-rose-600 dark:border-l-rose-400',
];

function vietnamToday() {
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

function parseUtcDate(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_RE.test(dateStr)) return null;
  const time = Date.parse(`${dateStr}T00:00:00.000Z`);
  if (!Number.isFinite(time)) return null;
  if (new Date(time).toISOString().slice(0, 10) !== dateStr) return null;
  return time;
}

function toDateString(time) {
  return new Date(time).toISOString().slice(0, 10);
}

function mondayOf(dateStr) {
  const time = parseUtcDate(dateStr);
  if (time === null) return null;
  const weekday = new Date(time).getUTCDay() || 7;
  return toDateString(time - (weekday - 1) * DAY_MS);
}

function addDays(dateStr, delta) {
  const time = parseUtcDate(dateStr);
  if (time === null) return dateStr;
  return toDateString(time + delta * DAY_MS);
}

function isValidAcademicYear(value) {
  const match = YEAR_RE.exec(value);
  return Boolean(match && Number(match[2]) === Number(match[1]) + 1);
}

function formatDayMonth(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

function formatDayNumber(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  return parts.length === 3 ? parts[2] : dateStr;
}

function parseTimeMinutes(value) {
  if (value === '24:00') return 1440;
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return 0;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}

function getClassAccent(key) {
  const text = String(key || '');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return CLASS_ACCENTS[hash % CLASS_ACCENTS.length];
}

function groupOverlappingSessions(dayItems) {
  if (!Array.isArray(dayItems) || dayItems.length === 0) return [];
  const sorted = [...dayItems]
    .map(item => ({
      ...item,
      startMinute: parseTimeMinutes(item.start),
      endMinute: parseTimeMinutes(item.end),
    }))
    .sort(
      (a, b) =>
        a.startMinute - b.startMinute ||
        a.endMinute - b.endMinute ||
        String(a.code || '').localeCompare(String(b.code || ''))
    );

  const clusters = [];
  for (const item of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && item.startMinute < last.maxEnd) {
      last.items.push(item);
      if (item.endMinute > last.maxEnd) {
        last.maxEnd = item.endMinute;
      }
    } else {
      clusters.push({ items: [item], maxEnd: item.endMinute });
    }
  }
  return clusters;
}

function SessionCard({ item, classBasePath, compact = false, isOverlapping = false }) {
  const accentClass = getClassAccent(item.classId || item.code);
  const classPath = `${classBasePath}/${item.classId}`;

  return (
    <Link
      to={classPath}
      aria-label={`Mở lớp ${item.code} ${item.name}, ${item.start} đến ${item.end}`}
      className={cn(
        'group block min-w-0 rounded-xl border border-line border-l-4 bg-raised text-left transition-colors duration-150 hover:border-brand hover:bg-hover',
        accentClass,
        isOverlapping && 'border-warning/60',
        compact ? 'p-2.5' : 'p-3.5'
      )}
    >
      <div className='flex items-start justify-between gap-2'>
        <span
          className={cn(
            'inline-flex items-center gap-1 font-semibold text-fg tabular-nums',
            compact ? 'text-xs' : 'text-sm'
          )}
        >
          <Clock className='h-3.5 w-3.5 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
          <span>
            {item.start}–{item.end}
          </span>
        </span>
        <ArrowUpRight
          className='h-4 w-4 shrink-0 text-fg-2 transition-colors duration-150 group-hover:text-brand'
          strokeWidth={1.75}
          aria-hidden='true'
        />
      </div>

      <div className={cn('mt-1.5 min-w-0', compact ? 'space-y-1' : 'space-y-1.5')}>
        <span className='inline-flex max-w-full items-center rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-semibold tracking-wide text-fg tabular-nums [overflow-wrap:anywhere]'>
          {item.code}
        </span>
        <p
          className={cn(
            'font-semibold text-fg [overflow-wrap:anywhere]',
            compact ? 'text-[13px] leading-[18px]' : 'text-sm leading-snug'
          )}
        >
          {item.name}
        </p>
        <p className='text-xs text-fg-2 tabular-nums [overflow-wrap:anywhere]'>
          {item.semester} · {item.academicYear}
        </p>
      </div>
    </Link>
  );
}

const selectClass =
    'min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-canvas px-3 py-2 text-sm text-fg focus:border-brand';

function QuickWeek({ terms, academicYear, semester, weekStart, selectedDate, jump }) {
  const scoped = terms.filter(
    (t) =>
      (!academicYear || t.academicYear === academicYear) &&
      (!semester || t.semester === semester),
  );
  const groups = scoped.sort((a, b) => a.startsOn.localeCompare(b.startsOn)).map(term => {
    const weeks = [];
    for (let day = mondayOf(term.startsOn); day && day <= term.endsOn; day = addDays(day, 7)) {
      weeks.push(day);
    }
    return { label: term.academicYear + ' · ' + term.semester, weeks };
  });
  const inTerm = groups.some(group => group.weeks.includes(weekStart));

  return (
    <>
      <label className='block min-w-0 space-y-1 text-xs font-medium text-fg-2'>
        <span className='block'>Tuần học</span>
        <select
          className={selectClass}
          value={inTerm ? weekStart : ''}
          onChange={(e) => jump(e.target.value)}
        >
          <option value='' disabled>Chọn tuần</option>
          {groups.map(({ label, weeks }) => (
            <optgroup key={label} label={label}>
              {weeks.map((day, index) => (
                <option key={day} value={day}>
                  Tuần {index + 1} · {formatDayMonth(day)} – {formatDayMonth(addDays(day, 6))}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className='block min-w-0 space-y-1 text-xs font-medium text-fg-2'>
        <span className='block'>Ngày cụ thể</span>
        <input
          type='date'
          className={selectClass}
          value={selectedDate}
          onChange={(e) => e.target.value && jump(e.target.value)}
        />
      </label>
    </>
  );
}

export default function TimetablePage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const today = useMemo(() => vietnamToday(), []);
  const currentWeekStart = useMemo(() => mondayOf(today), [today]);

  const rawWeekStart = (searchParams.get('weekStart') || '').trim();
  const weekStart = useMemo(
    () => mondayOf(rawWeekStart) || currentWeekStart,
    [rawWeekStart, currentWeekStart]
  );
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const isCurrentWeek = weekStart === currentWeekStart;

  const rawAcademicYear = (searchParams.get('academicYear') || '').trim();
  const academicYear = isValidAcademicYear(rawAcademicYear) ? rawAcademicYear : '';
  const rawSemester = (searchParams.get('semester') || '').trim().normalize('NFC');
  const semester = rawSemester.length >= 1 && rawSemester.length <= 30 ? rawSemester : '';

  const [mobileView, setMobileView] = useState('day');
  const [selectedDate, setSelectedDate] = useState(() =>
    today >= weekStart && today <= weekEnd ? today : weekStart
  );

  useEffect(() => {
    setSelectedDate(prev => {
      if (prev >= weekStart && prev <= weekEnd) return prev;
      if (today >= weekStart && today <= weekEnd) return today;
      return weekStart;
    });
  }, [weekStart, weekEnd, today]);

  const isTeacher = user?.role === 'TEACHER';
  const classBasePath = isTeacher ? '/giang-day/lop' : '/lop-cua-toi';
  const classesListPath = isTeacher ? '/giang-day/lop' : '/lop-cua-toi';
  const sessionNoun = isTeacher ? 'ca giảng dạy' : 'ca học';

  const queryParams = useMemo(() => {
    const params = { weekStart };
    if (academicYear) params.academicYear = academicYear;
    if (semester) params.semester = semester;
    return params;
  }, [weekStart, academicYear, semester]);

  const timetableQuery = useQuery({
    queryKey: [user?.id, 'timetable', queryParams],
    queryFn: () => get('/timetable', queryParams),
    enabled: Boolean(user?.id),
  });

  const items = timetableQuery.data?.items || [];
  const terms = timetableQuery.data?.terms || [];

  const academicYears = useMemo(() => {
    const set = new Set(terms.map(term => term.academicYear).filter(Boolean));
    if (academicYear) set.add(academicYear);
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [terms, academicYear]);

  const semesters = useMemo(() => {
    const scoped = academicYear
      ? terms.filter(term => term.academicYear === academicYear)
      : terms;
    const set = new Set(scoped.map(term => term.semester).filter(Boolean));
    if (semester) set.add(semester);
    return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [terms, academicYear, semester]);

  const days = useMemo(() => {
    const byDate = new Map();
    for (const item of items) {
      const list = byDate.get(item.date) || [];
      list.push(item);
      byDate.set(item.date, list);
    }
    return WEEKDAYS.map((meta, index) => {
      const date = addDays(weekStart, index);
      const dayItems = byDate.get(date) || [];
      const clusters = groupOverlappingSessions(dayItems);
      const hasOverlap = clusters.some(cluster => cluster.items.length > 1);
      return {
        ...meta,
        date,
        isToday: date === today,
        items: dayItems,
        clusters,
        hasOverlap,
      };
    });
  }, [items, weekStart, today]);

  const hasAnyOverlap = useMemo(() => days.some(day => day.hasOverlap), [days]);
  const activeDay = useMemo(
    () => days.find(day => day.date === selectedDate) || days[0],
    [days, selectedDate]
  );
  const busyDays = useMemo(() => days.filter(day => day.items.length > 0), [days]);

  const hasFilters = Boolean(academicYear || semester);
  const weekRangeLabel = `${formatDate(weekStart)} – ${formatDate(weekEnd)}`;

  function updateParams(patch) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      const clean = String(value ?? '').trim();
      if (clean) {
        next.set(key, clean);
      } else {
        next.delete(key);
      }
    }
    setSearchParams(next, { replace: true });
  }

  function handleYearChange(nextYear) {
    if (!nextYear) {
      updateParams({ academicYear: '' });
      return;
    }
    const nextYearSemesters = new Set(
      terms.filter(term => term.academicYear === nextYear).map(term => term.semester)
    );
    const keepSemester = !semester || nextYearSemesters.size === 0 || nextYearSemesters.has(semester);
    updateParams({
      academicYear: nextYear,
      semester: keepSemester ? semester : '',
    });
  }

  function handleClearFilters() {
    updateParams({ academicYear: '', semester: '' });
  }

  function handlePrevWeek() {
    const targetWeek = addDays(weekStart, -7);
    setSelectedDate(prev => addDays(prev, -7));
    updateParams({ weekStart: targetWeek });
  }

  function handleNextWeek() {
    const targetWeek = addDays(weekStart, 7);
    setSelectedDate(prev => addDays(prev, 7));
    updateParams({ weekStart: targetWeek });
  }

  function handleGoToday() {
    setSelectedDate(today);
    updateParams({ weekStart: currentWeekStart });
  }

  const emptyState = useMemo(() => {
    if (hasFilters) {
      return {
        title: `Không có ${sessionNoun} nào khớp bộ lọc trong tuần này`,
        description: `Tuần ${weekRangeLabel} không có lớp nào thuộc học kỳ và năm học đã chọn.`,
        action: (
          <div className='flex flex-wrap items-center justify-center gap-2'>
            <Button type='button' variant='outline' size='md' icon={FilterX} onClick={handleClearFilters}>
              Xóa bộ lọc
            </Button>
            {!isCurrentWeek ? (
              <Button type='button' variant='brand' size='md' icon={Calendar} onClick={handleGoToday}>
                Quay lại hôm nay
              </Button>
            ) : null}
          </div>
        ),
      };
    }

    if (!isCurrentWeek) {
      return {
        title: `Không có ${sessionNoun} trong tuần ${weekRangeLabel}`,
        description: 'Tuần bạn đang xem hiện chưa có ca nào. Bạn có thể chuyển sang tuần khác hoặc quay lại tuần hiện tại.',
        action: (
          <div className='flex flex-wrap items-center justify-center gap-2'>
            <Button type='button' variant='brand' size='md' icon={Calendar} onClick={handleGoToday}>
              Quay lại hôm nay
            </Button>
            <Button variant='outline' size='md' icon={BookOpen} to={classesListPath}>
              {isTeacher ? 'Xem lớp giảng dạy' : 'Xem lớp của tôi'}
            </Button>
          </div>
        ),
      };
    }

    if (terms.length === 0) {
      return {
        title: isTeacher ? 'Bạn chưa có lịch giảng dạy nào' : 'Bạn chưa có lịch học nào',
        description: isTeacher
          ? 'Tạo hoặc nhận phân công lớp học phần để lịch giảng dạy xuất hiện tại đây.'
          : 'Đăng ký lớp học phần đang mở để theo dõi thời khóa biểu hàng tuần của bạn.',
        action: (
          <Button
            variant='brand'
            size='md'
            icon={isTeacher ? BookOpen : Search}
            to={isTeacher ? '/giang-day/lop' : '/tim-lop'}
          >
            {isTeacher ? 'Mở lớp giảng dạy' : 'Tìm lớp học phần'}
          </Button>
        ),
      };
    }

    return {
      title: `Không có ${sessionNoun} trong tuần này`,
      description: `Tuần ${weekRangeLabel} không nằm trong khoảng ngày học của các lớp hiện có. Thử chuyển sang tuần trước hoặc tuần sau.`,
      action: (
        <div className='flex flex-wrap items-center justify-center gap-2'>
          <Button type='button' variant='outline' size='md' icon={ChevronLeft} onClick={handlePrevWeek}>
            Tuần trước
          </Button>
          <Button type='button' variant='outline' size='md' iconRight={ChevronRight} onClick={handleNextWeek}>
            Tuần sau
          </Button>
          <Button variant='brand' size='md' icon={BookOpen} to={classesListPath}>
            {isTeacher ? 'Lớp giảng dạy' : 'Lớp của tôi'}
          </Button>
        </div>
      ),
    };
  }, [hasFilters, isCurrentWeek, isTeacher, sessionNoun, weekRangeLabel, terms.length, classesListPath]);



  return (
    <div className='w-full min-w-0 space-y-panel'>
      <header className='flex flex-wrap items-start justify-between gap-3'>
        <div className='min-w-0 space-y-1'>
          <h1>{isTeacher ? 'Lịch giảng dạy' : 'Lịch học'}</h1>
          <p className='text-sm text-fg-2'>
            {isTeacher
              ? 'Theo dõi lịch giảng dạy theo tuần và mở nhanh các lớp bạn phụ trách.'
              : 'Theo dõi lịch học theo tuần và mở nhanh các lớp bạn đang theo học.'}
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='outline' size='md' icon={BookOpen} to={classesListPath}>
            {isTeacher ? 'Lớp giảng dạy' : 'Lớp của tôi'}
          </Button>
        </div>
      </header>

      <section
        aria-label='Điều khiển tuần và bộ lọc thời khóa biểu'
        className='space-y-4 rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
      >
        <div className='flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between'>
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              type='button'
              variant='outline'
              size='md'
              icon={ChevronLeft}
              onClick={handlePrevWeek}
              aria-label='Tuần trước'
            >
              <span className='hidden sm:inline'>Tuần trước</span>
            </Button>
            <Button
              type='button'
              variant={isCurrentWeek ? 'secondary' : 'brand'}
              size='md'
              icon={Calendar}
              onClick={handleGoToday}
            >
              Hôm nay
            </Button>
            <Button
              type='button'
              variant='outline'
              size='md'
              iconRight={ChevronRight}
              onClick={handleNextWeek}
              aria-label='Tuần sau'
            >
              <span className='hidden sm:inline'>Tuần sau</span>
            </Button>
          </div>

          <div className='flex flex-wrap items-center justify-between gap-2 lg:justify-end'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className='text-sm font-semibold text-fg tabular-nums'>
                Tuần {weekRangeLabel}
              </span>
              {isCurrentWeek ? (
                <span className='inline-flex items-center rounded-full border border-brand/40 bg-hover px-2.5 py-0.5 text-xs font-medium text-fg'>
                  Tuần này
                </span>
              ) : null}
            </div>

            <div
              role='group'
              aria-label='Chế độ hiển thị lịch trên điện thoại'
              className='inline-flex rounded-xl border border-line bg-canvas p-1 md:hidden'
            >
              <button
                type='button'
                aria-pressed={mobileView === 'day'}
                onClick={() => setMobileView('day')}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors duration-150',
                  mobileView === 'day'
                    ? 'bg-brand text-brand-fg'
                    : 'text-fg-2 hover:bg-hover hover:text-fg'
                )}
              >
                <List className='h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                <span>Theo ngày</span>
              </button>
              <button
                type='button'
                aria-pressed={mobileView === 'week'}
                onClick={() => setMobileView('week')}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors duration-150',
                  mobileView === 'week'
                    ? 'bg-brand text-brand-fg'
                    : 'text-fg-2 hover:bg-hover hover:text-fg'
                )}
              >
                <Columns3 className='h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                <span>Cả tuần</span>
              </button>
            </div>
          </div>
        </div>

        <div className='grid min-w-0 gap-3 border-t border-line pt-3 sm:grid-cols-2 xl:grid-cols-4'>
          <div className='min-w-0 space-y-1'>
            <label htmlFor='timetable-academic-year' className='block text-xs font-medium text-fg-2'>
              Năm học
            </label>
            <select
              id='timetable-academic-year'
              value={academicYear}
              onChange={event => handleYearChange(event.target.value)}
              className={selectClass}
            >
              <option value=''>Tất cả năm học</option>
              {academicYears.map(year => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          <div className='min-w-0 space-y-1'>
            <label htmlFor='timetable-semester' className='block text-xs font-medium text-fg-2'>
              Học kỳ
            </label>
            <select
              id='timetable-semester'
              value={semester}
              onChange={event => updateParams({ semester: event.target.value })}
              className={selectClass}
            >
              <option value=''>Tất cả học kỳ</option>
              {semesters.map(item => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <QuickWeek terms={terms} academicYear={academicYear} semester={semester} weekStart={weekStart}
            selectedDate={selectedDate} jump={day => {
              const monday = mondayOf(day);
              if (!monday) return;
              setSelectedDate(day);
              updateParams({ weekStart: monday });
            }} />
          {hasFilters ? (
            <div className='flex items-end'>
              <Button
                type='button'
                variant='outline'
                size='md'
                icon={FilterX}
                onClick={handleClearFilters}
                className='w-full sm:w-auto'
              >
                Xóa bộ lọc
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      {!timetableQuery.isLoading && !timetableQuery.error ? (
        <div
          aria-live='polite'
          className='flex flex-wrap items-center justify-between gap-2 text-sm text-fg-2'
        >
          <p className='tabular-nums'>
            Tuần <span className='font-medium text-fg'>{weekRangeLabel}</span>:{' '}
            <span className='font-semibold text-fg'>{items.length}</span> {sessionNoun}
          </p>
          {hasAnyOverlap ? (
            <p className='inline-flex items-center gap-1.5 text-[13px] font-medium text-warning-fg'>
              <AlertTriangle className='h-4 w-4 shrink-0 text-warning' strokeWidth={1.75} aria-hidden='true' />
              <span>Có các ca giao nhau trong tuần này</span>
            </p>
          ) : null}
        </div>
      ) : null}

      <Feedback
        loading={timetableQuery.isLoading}
        error={timetableQuery.error}
        empty={items.length === 0 ? emptyState : false}
        loadingText='Đang tải thời khóa biểu…'
        onRetry={() => timetableQuery.refetch()}
      >
        <section
          aria-label='Lịch theo ngày'
          className={cn('space-y-4', mobileView === 'day' ? 'block md:hidden' : 'hidden')}
        >
          <div
            role='group'
            aria-label='Chọn thứ trong tuần từ Thứ 2 đến Chủ nhật'
            className='grid grid-cols-7 gap-1 rounded-card border border-line bg-raised p-1.5 shadow-[var(--shadow-card)]'
          >
            {days.map(day => {
              const isSelected = day.date === activeDay.date;
              const hasSessions = day.items.length > 0;
              return (
                <button
                  key={day.date}
                  type='button'
                  aria-pressed={isSelected}
                  aria-label={`${day.label}, ${formatDate(day.date)}, ${day.items.length} ${sessionNoun}`}
                  onClick={() => setSelectedDate(day.date)}
                  className={cn(
                    'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 text-center transition-colors duration-150',
                    isSelected
                      ? 'border-brand bg-brand text-brand-fg'
                      : day.isToday
                        ? 'border-brand/50 bg-hover text-fg'
                        : 'border-transparent bg-transparent text-fg hover:bg-hover'
                  )}
                >
                  <span className='text-[11px] font-semibold'>{day.short}</span>
                  <span className='text-sm font-semibold tabular-nums'>
                    {formatDayNumber(day.date)}
                  </span>
                  <span
                    aria-hidden='true'
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      hasSessions
                        ? isSelected
                          ? 'bg-brand-fg'
                          : 'bg-brand'
                        : 'bg-transparent'
                    )}
                  />
                </button>
              );
            })}
          </div>

          <div className='space-y-3 rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'>
            <div className='flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='text-base font-semibold text-fg'>
                  {activeDay.label}, {formatDate(activeDay.date)}
                </h2>
                {activeDay.isToday ? (
                  <span className='inline-flex items-center rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-brand-fg'>
                    Hôm nay
                  </span>
                ) : null}
              </div>
              <span className='text-xs font-medium text-fg-2 tabular-nums'>
                {activeDay.items.length} {sessionNoun}
              </span>
            </div>

            {activeDay.clusters.length > 0 ? (
              <div className='space-y-3'>
                {activeDay.clusters.map((cluster, clusterIndex) => {
                  const isOverlapping = cluster.items.length > 1;
                  if (!isOverlapping) {
                    const item = cluster.items[0];
                    return (
                      <SessionCard
                        key={`${item.classId}-${item.date}-${item.start}-${item.end}`}
                        item={item}
                        classBasePath={classBasePath}
                      />
                    );
                  }

                  return (
                    <div
                      key={`overlap-${activeDay.date}-${clusterIndex}`}
                      className='space-y-2 rounded-xl border border-warning/60 bg-canvas p-2.5'
                    >
                      <div className='flex items-center gap-1.5 text-xs font-semibold text-warning-fg'>
                        <AlertTriangle
                          className='h-4 w-4 shrink-0 text-warning'
                          strokeWidth={1.75}
                          aria-hidden='true'
                        />
                        <span className='tabular-nums'>
                          Trùng giờ · {cluster.items.length} ca
                        </span>
                      </div>
                      <div className='space-y-2'>
                        {cluster.items.map(item => (
                          <SessionCard
                            key={`${item.classId}-${item.date}-${item.start}-${item.end}`}
                            item={item}
                            classBasePath={classBasePath}
                            isOverlapping
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className='space-y-3 py-4 text-center'>
                <p className='text-sm font-medium text-fg'>
                  Không có {sessionNoun} vào {activeDay.label}, {formatDate(activeDay.date)}.
                </p>
                {busyDays.length > 0 ? (
                  <div className='space-y-2'>
                    <p className='text-xs text-fg-2'>Chuyển nhanh tới ngày có lịch trong tuần:</p>
                    <div className='flex flex-wrap items-center justify-center gap-1.5'>
                      {busyDays.map(day => (
                        <Button
                          key={day.date}
                          type='button'
                          variant='outline'
                          size='xs'
                          onClick={() => setSelectedDate(day.date)}
                        >
                          {day.short} ({formatDayMonth(day.date)})
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {selectedDate !== today ? (
                  <div>
                    <Button type='button' variant='brand' size='sm' icon={Calendar} onClick={handleGoToday}>
                      Quay lại hôm nay
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>

        <section
          aria-label='Lịch tuần từ Thứ 2 đến Chủ nhật'
          className={cn('space-y-2', mobileView === 'week' ? 'block' : 'hidden md:block')}
        >
          <div
            role='region'
            aria-label='Bảng lịch tuần từ Thứ 2 đến Chủ nhật'
            tabIndex={0}
            className='w-full overflow-x-auto rounded-card border border-line bg-raised shadow-[var(--shadow-card)]'
          >
            <div className='grid min-w-[840px] grid-cols-7 divide-x divide-line xl:min-w-0'>
              {days.map(day => (
                <div key={day.date} className='flex min-w-0 flex-col'>
                  <div
                    className={cn(
                      'border-b border-line px-2.5 py-3',
                      day.date === selectedDate ? 'bg-brand/15 ring-1 ring-inset ring-brand/50' : day.isToday ? 'bg-hover' : 'bg-canvas/70'
                    )}
                  >
                    <div className='flex items-center justify-between gap-1'>
                      <span className='text-sm font-semibold text-fg'>{day.label}</span>
                      {day.isToday ? (
                        <span className='inline-flex items-center rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-brand-fg'>
                          Hôm nay
                        </span>
                      ) : null}
                    </div>
                    <div className='mt-0.5 flex items-center justify-between gap-1 text-xs text-fg-2 tabular-nums'>
                      <span>{formatDayMonth(day.date)}</span>
                      <span>{day.items.length > 0 ? `${day.items.length} ca` : 'Trống'}</span>
                    </div>
                  </div>

                  <div className='flex min-h-[220px] flex-1 flex-col gap-2 p-2'>
                    {day.clusters.length > 0 ? (
                      day.clusters.map((cluster, clusterIndex) => {
                        const isOverlapping = cluster.items.length > 1;
                        if (!isOverlapping) {
                          const item = cluster.items[0];
                          return (
                            <SessionCard
                              key={`${item.classId}-${item.date}-${item.start}-${item.end}`}
                              item={item}
                              classBasePath={classBasePath}
                              compact
                            />
                          );
                        }

                        return (
                          <div
                            key={`week-overlap-${day.date}-${clusterIndex}`}
                            className='space-y-1.5 rounded-xl border border-warning/60 bg-canvas p-1.5'
                          >
                            <div className='flex items-center gap-1 px-1 text-[11px] font-semibold text-warning-fg tabular-nums'>
                              <AlertTriangle
                                className='h-3.5 w-3.5 shrink-0 text-warning'
                                strokeWidth={1.75}
                                aria-hidden='true'
                              />
                              <span>Trùng giờ ({cluster.items.length})</span>
                            </div>
                            <div className='space-y-1.5'>
                              {cluster.items.map(item => (
                                <SessionCard
                                  key={`${item.classId}-${item.date}-${item.start}-${item.end}`}
                                  item={item}
                                  classBasePath={classBasePath}
                                  compact
                                  isOverlapping
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className='flex flex-1 items-center justify-center rounded-xl border border-dashed border-line px-2 py-6 text-center text-xs text-fg-2'>
                        Không có lịch
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className='text-xs text-fg-2 xl:hidden'>
            Cuộn ngang trong khung lịch để xem đủ Thứ 2 đến Chủ nhật.
          </p>
        </section>
      </Feedback>
    </div>
  );
}
