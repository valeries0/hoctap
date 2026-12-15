import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  Filter,
  FolderKanban,
  Lock,
  RefreshCw,
  ShieldAlert,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { get } from '../lib/api';
import { cn } from '../lib/cn';
import { SCORE_BANDS, countInBand } from '../lib/scoreBands';
import {
  KpiCard,
  ScoreHistogramChart,
  SegmentedBarChart,
  TermFilterBar,
  formatDecimal,
  formatInt,
  formatPercent,
} from './AcademicCharts';
import Button from './ui/Button';
import Feedback from './ui/Feedback';

const PUBLICATION_LABELS = {
  UNPUBLISHED: 'Chưa công bố',
  PUBLISHED: 'Đã công bố',
  CHANGED: 'Bản nháp mới chưa công bố',
};

const ROLE_LABELS = {
  STUDENT: 'Sinh viên',
  TEACHER: 'Giảng viên',
  ADMIN: 'Quản trị viên',
};

const TEACHER_RESULT_LABELS = {
  passed: 'Có sinh viên đạt',
  failed: 'Có sinh viên chưa đạt',
  missing: 'Còn thiếu điểm',
};

const TEACHER_ATTENDANCE_LABELS = {
  present: 'Có lượt Có mặt',
  absent: 'Có lượt Vắng',
  excused: 'Có lượt Có phép',
};

function buildQueryString(params) {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      sp.set(key, String(value).trim());
    }
  }
  const text = sp.toString();
  return text ? `?${text}` : '';
}

function OpenBadge({ isOpen }) {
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

function TeacherDashboardView({
  data,
  isFetching,
  onRefresh,
  academicYear,
  semester,
  onAcademicYearChange,
  onSemesterChange,
  onClearTerm,
}) {
  const [chartFilter, setChartFilter] = useState(null);

  useEffect(() => {
    setChartFilter(null);
  }, [academicYear, semester]);

  const stats = data?.stats || null;
  const classes = useMemo(() => (Array.isArray(data?.classes) ? data.classes : []), [data]);
  const terms = Array.isArray(data?.terms) ? data.terms : [];
  const attendance = stats?.attendance || { present: 0, absent: 0, excused: 0 };
  const histogram = Array.isArray(stats?.histogram) ? stats.histogram : [];

  const enrolledCount = Number(stats?.enrolledCount) || 0;
  const missingCount = Number(stats?.missingCount) || 0;
  const completedCount = Number(stats?.completedCount) || 0;
  const passedCount = Number(stats?.passedCount) || 0;
  const failedCount = Number(stats?.failedCount) || 0;

  const filteredClasses = useMemo(() => {
    if (!chartFilter) return classes;
    if (chartFilter.type === 'bucket') {
      const band = SCORE_BANDS[chartFilter.value];
      return classes.filter(item => countInBand(item?.stats?.histogram, band) > 0);
    }
    if (chartFilter.type === 'result') {
      if (chartFilter.value === 'passed') {
        return classes.filter(item => (Number(item?.stats?.passedCount) || 0) > 0);
      }
      if (chartFilter.value === 'failed') {
        return classes.filter(item => (Number(item?.stats?.failedCount) || 0) > 0);
      }
      if (chartFilter.value === 'missing') {
        return classes.filter(item => (Number(item?.stats?.missingCount) || 0) > 0);
      }
    }
    if (chartFilter.type === 'attendance') {
      return classes.filter(item => (Number(item?.stats?.attendance?.[chartFilter.value]) || 0) > 0);
    }
    return classes;
  }, [classes, chartFilter]);

  const resultItems = [
    { key: 'passed', label: 'Đạt', count: passedCount, tone: 'success' },
    { key: 'failed', label: 'Chưa đạt', count: failedCount, tone: 'danger' },
    { key: 'missing', label: 'Chưa có điểm', count: missingCount, tone: 'warning' },
  ];

  const attendanceItems = [
    { key: 'present', label: 'Có mặt', count: attendance.present, tone: 'success' },
    { key: 'absent', label: 'Vắng', count: attendance.absent, tone: 'danger' },
    { key: 'excused', label: 'Có phép', count: attendance.excused, tone: 'warning' },
  ];

  const activeFilterLabel = chartFilter
    ? chartFilter.type === 'bucket'
      ? `Phổ điểm ${SCORE_BANDS[chartFilter.value]?.label ?? chartFilter.value}`
      : chartFilter.type === 'result'
        ? TEACHER_RESULT_LABELS[chartFilter.value]
        : TEACHER_ATTENDANCE_LABELS[chartFilter.value]
    : null;

  const hasTermFilter = Boolean(academicYear || semester);

  return (
    <div className='space-y-panel'>
      <header className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
        <div className='min-w-0'>
          <h1>Tổng quan giảng dạy</h1>
          <p className='mt-1 text-sm text-fg-2'>
            Theo dõi sĩ số, tiến độ nhập điểm, phổ điểm và chuyên cần của các lớp phụ trách.
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='brand' size='md' to='/giang-day/lop' icon={BookOpen}>
            Lớp giảng dạy
          </Button>
          <Button
            type='button'
            variant='outline'
            size='md'
            icon={RefreshCw}
            loading={isFetching}
            onClick={onRefresh}
          >
            Làm mới
          </Button>
        </div>
      </header>

      <TermFilterBar
        terms={terms}
        academicYear={academicYear}
        semester={semester}
        onAcademicYearChange={onAcademicYearChange}
        onSemesterChange={onSemesterChange}
        onClear={onClearTerm}
      />

      <div className='grid grid-cols-2 gap-2 lg:grid-cols-4'>
        <KpiCard
          label='Sĩ số đang học'
          value={formatInt(enrolledCount)}
          hint={`Trên ${formatInt(classes.length)} lớp phụ trách`}
          icon={Users}
        />
        <KpiCard
          label='Thiếu điểm'
          value={formatInt(missingCount)}
          hint={`${formatInt(completedCount)} lượt đã đủ điểm`}
          icon={AlertTriangle}
          tone={missingCount > 0 ? 'warning' : 'default'}
        />
        <KpiCard
          label='Điểm trung bình'
          value={formatDecimal(stats?.average)}
          hint={completedCount > 0 ? 'Trung bình các lượt đủ điểm' : 'Chưa có lượt đủ điểm'}
          icon={BarChart3}
        />
        <KpiCard
          label='Tỷ lệ đạt'
          value={formatPercent(stats?.passRate)}
          hint={
            completedCount > 0
              ? `${formatInt(passedCount)} đạt · ${formatInt(failedCount)} chưa đạt`
              : 'Không có tổng kết để tính'
          }
          icon={Award}
          tone={stats?.passRate !== null && stats?.passRate !== undefined && stats.passRate >= 50 ? 'success' : 'default'}
        />
      </div>

      <div className='grid min-w-0 grid-cols-1 gap-panel md:grid-cols-2 2xl:grid-cols-4'>
        <ScoreHistogramChart
          histogram={histogram}
          selectedBucket={chartFilter?.type === 'bucket' ? chartFilter.value : null}
          onSelectBucket={bucket =>
            setChartFilter(bucket === null ? null : { type: 'bucket', value: bucket })
          }
          unitLabel='lượt học'
          title='Phổ điểm các lớp phụ trách'
          subtitle='Chọn một cột để lọc các lớp có sinh viên thuộc khoảng điểm đó.'
          className='md:col-span-2'
        />

        <SegmentedBarChart
          title='Kết quả học tập'
          subtitle='Chọn nhóm để lọc danh sách lớp phụ trách.'
          items={resultItems}
          selectedKey={chartFilter?.type === 'result' ? chartFilter.value : null}
          onSelectKey={key => setChartFilter(key === null ? null : { type: 'result', value: key })}
          unitLabel='lượt học'
        />

        <SegmentedBarChart
          title='Chuyên cần đã ghi nhận'
          subtitle='Chọn trạng thái để lọc danh sách lớp.'
          items={attendanceItems}
          selectedKey={chartFilter?.type === 'attendance' ? chartFilter.value : null}
          onSelectKey={key =>
            setChartFilter(key === null ? null : { type: 'attendance', value: key })
          }
          unitLabel='lượt'
        />
      </div>

      <section
        aria-label='Danh sách lớp phụ trách'
        className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'
      >
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div className='min-w-0'>
            <h2 className='text-base font-semibold text-fg'>Danh sách lớp phụ trách</h2>
            <p aria-live='polite' className='mt-0.5 text-sm text-fg-2 tabular-nums'>
              Hiển thị <strong className='text-fg'>{formatInt(filteredClasses.length)}</strong> /
              {' '}
              {formatInt(classes.length)} lớp
              {activeFilterLabel ? ` · Đang lọc: ${activeFilterLabel}` : ''}
            </p>
          </div>

          {chartFilter ? (
            <div className='flex flex-wrap items-center gap-2'>
              <span className='inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-hover px-3 py-1 text-xs font-medium text-fg'>
                <Filter className='h-3.5 w-3.5 text-brand' strokeWidth={1.75} aria-hidden='true' />
                <span>{activeFilterLabel}</span>
              </span>
              <Button type='button' variant='outline' size='sm' icon={X} onClick={() => setChartFilter(null)}>
                Xóa lọc
              </Button>
            </div>
          ) : null}
        </div>

        {classes.length === 0 ? (
          <div className='mt-4 flex flex-col items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-6 text-center'>
            <p className='text-sm text-fg-2'>
              {hasTermFilter
                ? 'Không có lớp phụ trách nào trong học kỳ đã chọn.'
                : 'Bạn chưa phụ trách lớp học phần nào.'}
            </p>
            {hasTermFilter ? (
              <Button type='button' variant='outline' size='sm' onClick={onClearTerm}>
                Xóa lọc học kỳ
              </Button>
            ) : (
              <Button variant='brand' size='sm' to='/giang-day/lop'>
                Đi tới lớp giảng dạy
              </Button>
            )}
          </div>
        ) : filteredClasses.length === 0 ? (
          <div className='mt-4 flex flex-col items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-6 text-center'>
            <p className='text-sm text-fg-2'>Không có lớp nào khớp với nhóm biểu đồ đang chọn.</p>
            <Button type='button' variant='outline' size='sm' icon={X} onClick={() => setChartFilter(null)}>
              Xóa lọc biểu đồ
            </Button>
          </div>
        ) : (
          <div className='mt-4 grid grid-cols-1 gap-3 md:grid-cols-2'>
            {filteredClasses.map(({ class: cls, stats: classStats }) => (
              <article
                key={cls.id}
                className='flex min-w-0 flex-col justify-between rounded-xl border border-line bg-canvas p-4'
              >
                <div className='space-y-2'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='rounded-lg border border-line bg-raised px-2 py-0.5 text-xs font-semibold text-fg tabular-nums'>
                      {cls.code}
                    </span>
                    <span className='text-xs text-fg-2 tabular-nums'>
                      {cls.semester} · {cls.academicYear} · {cls.credits} tín chỉ
                    </span>
                    <OpenBadge isOpen={cls.isOpen} />
                    <PublicationBadge state={cls.publicationState} />
                  </div>

                  <h3 className='text-base font-semibold text-fg [overflow-wrap:anywhere]'>
                    {cls.name}
                  </h3>

                  <dl className='grid grid-cols-2 gap-2 pt-1 text-xs sm:grid-cols-4'>
                    <div className='rounded-lg border border-line bg-raised px-2.5 py-2'>
                      <dt className='text-fg-2'>Sĩ số</dt>
                      <dd className='mt-0.5 font-semibold text-fg tabular-nums'>
                        {formatInt(cls.enrolledCount)}/{formatInt(cls.capacity)}
                      </dd>
                    </div>
                    <div className='rounded-lg border border-line bg-raised px-2.5 py-2'>
                      <dt className='text-fg-2'>Thiếu điểm</dt>
                      <dd className='mt-0.5 font-semibold text-fg tabular-nums'>
                        {formatInt(classStats?.missingCount)}
                      </dd>
                    </div>
                    <div className='rounded-lg border border-line bg-raised px-2.5 py-2'>
                      <dt className='text-fg-2'>Trung bình</dt>
                      <dd className='mt-0.5 font-semibold text-fg tabular-nums'>
                        {formatDecimal(classStats?.average)}
                      </dd>
                    </div>
                    <div className='rounded-lg border border-line bg-raised px-2.5 py-2'>
                      <dt className='text-fg-2'>Tỷ lệ đạt</dt>
                      <dd className='mt-0.5 font-semibold text-fg tabular-nums'>
                        {formatPercent(classStats?.passRate)}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className='mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3'>
                  <Button variant='brand' size='sm' to={`/giang-day/lop/${cls.id}`} iconRight={ArrowRight}>
                    Mở lớp
                  </Button>
                  <Button variant='outline' size='sm' to={`/giang-day/lop/${cls.id}?tab=stats`}>
                    Thống kê
                  </Button>
                  <Button variant='ghost' size='sm' to={`/giang-day/lop/${cls.id}?tab=grades`}>
                    Bảng điểm
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function AdminDashboardView({
  data,
  isFetching,
  onRefresh,
  academicYear,
  semester,
  onAcademicYearChange,
  onSemesterChange,
  onClearTerm,
}) {
  const [chartFilter, setChartFilter] = useState(null);

  useEffect(() => {
    setChartFilter(null);
  }, [academicYear, semester]);

  const terms = Array.isArray(data?.terms) ? data.terms : [];
  const classes = useMemo(() => (Array.isArray(data?.classes) ? data.classes : []), [data]);
  const usersByRole = data?.usersByRole || { STUDENT: 0, TEACHER: 0, ADMIN: 0 };
  const publicationCounts = data?.publicationCounts || {
    UNPUBLISHED: 0,
    PUBLISHED: 0,
    CHANGED: 0,
  };

  const userCount = Number(data?.userCount) || 0;
  const classCount = Number(data?.classCount) || 0;
  const openCount = Number(data?.openCount) || 0;
  const closedCount = Math.max(0, classCount - openCount);
  const publishedCount = Number(data?.publishedCount) || 0;
  const hasTermFilter = Boolean(academicYear || semester);

  const filteredClasses = useMemo(() => {
    if (!chartFilter || chartFilter.type === 'role') return classes;
    if (chartFilter.type === 'open') {
      const wantOpen = chartFilter.value === 'open';
      return classes.filter(cls => Boolean(cls.isOpen) === wantOpen);
    }
    if (chartFilter.type === 'publication') {
      return classes.filter(cls => cls.publicationState === chartFilter.value);
    }
    return classes;
  }, [classes, chartFilter]);

  const roleItems = [
    { key: 'STUDENT', label: 'Sinh viên', count: usersByRole.STUDENT, tone: 'brand' },
    { key: 'TEACHER', label: 'Giảng viên', count: usersByRole.TEACHER, tone: 'warning' },
    { key: 'ADMIN', label: 'Quản trị viên', count: usersByRole.ADMIN, tone: 'neutral' },
  ];

  const openItems = [
    { key: 'open', label: 'Đang mở đăng ký', count: openCount, tone: 'success' },
    { key: 'closed', label: 'Đã đóng đăng ký', count: closedCount, tone: 'neutral' },
  ];

  const publicationItems = [
    { key: 'PUBLISHED', label: 'Đã công bố', count: publicationCounts.PUBLISHED, tone: 'success' },
    {
      key: 'CHANGED',
      label: 'Bản nháp mới chưa công bố',
      count: publicationCounts.CHANGED,
      tone: 'warning',
    },
    { key: 'UNPUBLISHED', label: 'Chưa công bố', count: publicationCounts.UNPUBLISHED, tone: 'neutral' },
  ];

  const activeFilterLabel = chartFilter
    ? chartFilter.type === 'role'
      ? `Vai trò: ${ROLE_LABELS[chartFilter.value] || chartFilter.value}`
      : chartFilter.type === 'open'
        ? chartFilter.value === 'open'
          ? 'Trạng thái: Đang mở đăng ký'
          : 'Trạng thái: Đã đóng đăng ký'
        : `Công bố điểm: ${PUBLICATION_LABELS[chartFilter.value] || chartFilter.value}`
    : null;

  const usersManageTo = `/quan-tri/tai-khoan${buildQueryString(
    chartFilter?.type === 'role' ? { role: chartFilter.value } : {}
  )}`;

  const assignmentsManageTo = `/quan-tri/lop-hoc-phan${buildQueryString({
    academicYear,
    semester,
    isOpen: chartFilter?.type === 'open' ? (chartFilter.value === 'open' ? 'true' : 'false') : '',
    publicationState: chartFilter?.type === 'publication' ? chartFilter.value : '',
  })}`;

  return (
    <div className='space-y-panel'>
      <header className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
        <div className='min-w-0'>
          <h1>Tổng quan quản trị</h1>
          <p className='mt-1 text-sm text-fg-2'>
            Theo dõi cơ cấu tài khoản toàn hệ thống và trạng thái vận hành các lớp học phần.
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='brand' size='md' to='/quan-tri/tai-khoan' icon={Users}>
            Tài khoản
          </Button>
          <Button variant='outline' size='md' to='/quan-tri/lop-hoc-phan' icon={FolderKanban}>
            Phân công lớp
          </Button>
          <Button
            type='button'
            variant='outline'
            size='md'
            icon={RefreshCw}
            loading={isFetching}
            onClick={onRefresh}
          >
            Làm mới
          </Button>
        </div>
      </header>

      <TermFilterBar
        terms={terms}
        academicYear={academicYear}
        semester={semester}
        onAcademicYearChange={onAcademicYearChange}
        onSemesterChange={onSemesterChange}
        onClear={onClearTerm}
      />

      <div className='grid grid-cols-2 gap-2 lg:grid-cols-4'>
        <KpiCard
          label='Tổng tài khoản'
          value={formatInt(userCount)}
          hint='Toàn hệ thống, không phụ thuộc học kỳ'
          icon={Users}
          tone='brand'
        />
        <KpiCard
          label='Lớp học phần'
          value={formatInt(classCount)}
          hint={hasTermFilter ? 'Trong học kỳ đang lọc' : 'Tất cả học kỳ'}
          icon={BookOpen}
        />
        <KpiCard
          label='Lớp đang mở'
          value={formatInt(openCount)}
          hint={`${formatInt(closedCount)} lớp đã đóng đăng ký`}
          icon={CheckCircle2}
          tone={openCount > 0 ? 'success' : 'default'}
        />
        <KpiCard
          label='Lớp từng công bố điểm'
          value={formatInt(publishedCount)}
          hint={`${formatInt(publicationCounts.PUBLISHED)} đã công bố · ${formatInt(publicationCounts.CHANGED)} có bản nháp mới`}
          icon={FileCheck2}
        />
      </div>

      <div className='grid min-w-0 grid-cols-1 gap-panel lg:grid-cols-4'>
        <div className='space-y-panel lg:col-span-2'>
          <SegmentedBarChart
            title='Tiến độ công bố điểm'
            subtitle='Chọn trạng thái để lọc danh sách lớp học phần bên dưới.'
            items={publicationItems}
            selectedKey={chartFilter?.type === 'publication' ? chartFilter.value : null}
            onSelectKey={key =>
              setChartFilter(key === null ? null : { type: 'publication', value: key })
            }
            unitLabel='lớp'
          />

          <SegmentedBarChart
            title='Trạng thái mở đăng ký'
            subtitle='Chọn nhóm để lọc lớp đang mở hoặc đã đóng.'
            items={openItems}
            selectedKey={chartFilter?.type === 'open' ? chartFilter.value : null}
            onSelectKey={key => setChartFilter(key === null ? null : { type: 'open', value: key })}
            unitLabel='lớp'
          />
        </div>

        <div className='space-y-panel lg:col-span-2'>
          <SegmentedBarChart
            title='Tài khoản theo vai trò'
            subtitle='Số liệu toàn hệ thống, không phụ thuộc bộ lọc học kỳ. Chọn vai trò để mở danh sách tài khoản tương ứng.'
            items={roleItems}
            selectedKey={chartFilter?.type === 'role' ? chartFilter.value : null}
            onSelectKey={key => setChartFilter(key === null ? null : { type: 'role', value: key })}
            unitLabel='tài khoản'
          />

          {chartFilter?.type === 'role' ? (
            <div
              aria-live='polite'
              className='flex flex-wrap items-center justify-between gap-3 rounded-card border border-brand/40 bg-raised p-4 shadow-[var(--shadow-card)]'
            >
              <p className='text-sm text-fg'>
                Đã chọn nhóm <strong>{ROLE_LABELS[chartFilter.value]}</strong>.
              </p>
              <div className='flex flex-wrap items-center gap-2'>
                <Button variant='brand' size='sm' to={usersManageTo} iconRight={ArrowRight}>
                  Mở danh sách tài khoản
                </Button>
                <Button type='button' variant='outline' size='sm' icon={X} onClick={() => setChartFilter(null)}>
                  Xóa chọn
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <section
        aria-label='Danh sách lớp học phần tổng hợp'
        className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'
      >
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div className='min-w-0'>
            <h2 className='text-base font-semibold text-fg'>Danh sách lớp học phần</h2>
            <p aria-live='polite' className='mt-0.5 text-sm text-fg-2 tabular-nums'>
              Hiển thị <strong className='text-fg'>{formatInt(filteredClasses.length)}</strong> /
              {' '}
              {formatInt(classes.length)} lớp
              {activeFilterLabel && chartFilter?.type !== 'role' ? ` · Đang lọc: ${activeFilterLabel}` : ''}
            </p>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            {chartFilter && chartFilter.type !== 'role' ? (
              <>
                <span className='inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-hover px-3 py-1 text-xs font-medium text-fg'>
                  <Filter className='h-3.5 w-3.5 text-brand' strokeWidth={1.75} aria-hidden='true' />
                  <span>{activeFilterLabel}</span>
                </span>
                <Button type='button' variant='outline' size='sm' icon={X} onClick={() => setChartFilter(null)}>
                  Xóa lọc
                </Button>
              </>
            ) : null}
            <Button variant='outline' size='sm' to={assignmentsManageTo} iconRight={ArrowRight}>
              Mở quản lý phân công
            </Button>
          </div>
        </div>

        {classes.length === 0 ? (
          <div className='mt-4 flex flex-col items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-6 text-center'>
            <p className='text-sm text-fg-2'>
              {hasTermFilter
                ? 'Không có lớp học phần nào trong học kỳ đã chọn.'
                : 'Hệ thống chưa có lớp học phần nào.'}
            </p>
            {hasTermFilter ? (
              <Button type='button' variant='outline' size='sm' onClick={onClearTerm}>
                Xóa lọc học kỳ
              </Button>
            ) : null}
          </div>
        ) : filteredClasses.length === 0 ? (
          <div className='mt-4 flex flex-col items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-6 text-center'>
            <p className='text-sm text-fg-2'>Không có lớp nào thuộc nhóm trạng thái đang chọn.</p>
            <Button type='button' variant='outline' size='sm' icon={X} onClick={() => setChartFilter(null)}>
              Xóa lọc biểu đồ
            </Button>
          </div>
        ) : (
          <>
            <div className='mt-4 space-y-3 md:hidden'>
              {filteredClasses.map(cls => (
                <article key={cls.id} className='rounded-xl border border-line bg-canvas p-3.5'>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <span className='rounded-lg border border-line bg-raised px-2 py-0.5 text-xs font-semibold text-fg tabular-nums'>
                      {cls.code}
                    </span>
                    <span className='text-xs text-fg-2 tabular-nums'>
                      {cls.semester} · {cls.academicYear} · {cls.credits} tín chỉ
                    </span>
                  </div>
                  <p className='mt-1.5 text-sm font-semibold text-fg [overflow-wrap:anywhere]'>
                    {cls.name}
                  </p>
                  <div className='mt-2 flex flex-wrap items-center gap-1.5'>
                    <OpenBadge isOpen={cls.isOpen} />
                    <PublicationBadge state={cls.publicationState} />
                  </div>
                  <div className='mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs text-fg-2'>
                    <span className='inline-flex items-center gap-1'>
                      <User className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                      <span className='text-fg [overflow-wrap:anywhere]'>
                        {cls.teacher?.fullName || '—'}
                      </span>
                    </span>
                    <span className='font-semibold text-fg tabular-nums'>
                      Sĩ số: {formatInt(cls.enrolledCount)}/{formatInt(cls.capacity)}
                    </span>
                  </div>
                  <div className='mt-3'>
                    <Button
                      variant='outline'
                      size='sm'
                      to={`/quan-tri/lop-hoc-phan${buildQueryString({ q: cls.code })}`}
                      iconRight={ArrowRight}
                      className='w-full'
                    >
                      Phân công giảng viên
                    </Button>
                  </div>
                </article>
              ))}
            </div>

            <div
              role='region'
              aria-label='Bảng tổng hợp lớp học phần'
              className='mt-4 hidden overflow-x-auto md:block'
            >
              <table className='w-full border-collapse text-left text-sm'>
                <thead>
                  <tr className='border-b border-line text-[13px] text-fg-2'>
                    <th scope='col' className='py-2.5 pr-3 font-medium'>
                      Lớp học phần
                    </th>
                    <th scope='col' className='px-3 py-2.5 font-medium'>
                      Học kỳ
                    </th>
                    <th scope='col' className='px-3 py-2.5 font-medium'>
                      Giảng viên
                    </th>
                    <th scope='col' className='px-3 py-2.5 text-right font-medium'>
                      Sĩ số
                    </th>
                    <th scope='col' className='px-3 py-2.5 font-medium'>
                      Đăng ký
                    </th>
                    <th scope='col' className='px-3 py-2.5 font-medium'>
                      Công bố điểm
                    </th>
                    <th scope='col' className='py-2.5 pl-3 text-right font-medium'>
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-line'>
                  {filteredClasses.map(cls => (
                    <tr key={cls.id} className='hover:bg-hover'>
                      <td className='py-2.5 pr-3'>
                        <p className='font-semibold text-fg tabular-nums'>{cls.code}</p>
                        <p className='text-xs text-fg-2 [overflow-wrap:anywhere]'>{cls.name}</p>
                      </td>
                      <td className='px-3 py-2.5 whitespace-nowrap text-fg-2 tabular-nums'>
                        {cls.semester} · {cls.academicYear} · {cls.credits} tín chỉ
                      </td>
                      <td className='px-3 py-2.5 text-fg [overflow-wrap:anywhere]'>
                        {cls.teacher?.fullName || '—'}
                      </td>
                      <td className='px-3 py-2.5 text-right font-semibold text-fg tabular-nums'>
                        {formatInt(cls.enrolledCount)}/{formatInt(cls.capacity)}
                      </td>
                      <td className='px-3 py-2.5'>
                        <OpenBadge isOpen={cls.isOpen} />
                      </td>
                      <td className='px-3 py-2.5'>
                        <PublicationBadge state={cls.publicationState} />
                      </td>
                      <td className='py-2.5 pl-3 text-right'>
                        <Button
                          variant='ghost'
                          size='sm'
                          to={`/quan-tri/lop-hoc-phan${buildQueryString({ q: cls.code })}`}
                          iconRight={ArrowRight}
                        >
                          Phân công
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default function Dashboard({ role }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedRole = role === 'TEACHER' || role === 'ADMIN' ? role : user?.role;
  const isSupportedRole = requestedRole === 'TEACHER' || requestedRole === 'ADMIN';
  const isAuthorized = Boolean(isSupportedRole && user?.role === requestedRole);

  const academicYear = (searchParams.get('academicYear') || '').trim();
  const semester = (searchParams.get('semester') || '').trim();

  const queryParams = useMemo(() => {
    const next = {};
    if (academicYear) next.academicYear = academicYear;
    if (semester) next.semester = semester;
    return next;
  }, [academicYear, semester]);

  const dashboardQuery = useQuery({
    queryKey: [user?.id, 'dashboard', requestedRole, queryParams],
    queryFn: () => get('/dashboard', queryParams),
    enabled: Boolean(isAuthorized && user?.id),
    refetchOnMount: 'always',
  });

  function handleAcademicYearChange(nextYear) {
    const next = new URLSearchParams(searchParams);
    if (nextYear) {
      next.set('academicYear', nextYear);
    } else {
      next.delete('academicYear');
    }
    const availableTerms = Array.isArray(dashboardQuery.data?.terms) ? dashboardQuery.data.terms : [];
    if (
      semester &&
      nextYear &&
      !availableTerms.some(term => term.academicYear === nextYear && term.semester === semester)
    ) {
      next.delete('semester');
    }
    setSearchParams(next, { replace: true });
  }

  function handleSemesterChange(nextSemester) {
    const next = new URLSearchParams(searchParams);
    if (nextSemester) {
      next.set('semester', nextSemester);
    } else {
      next.delete('semester');
    }
    setSearchParams(next, { replace: true });
  }

  function handleClearTerm() {
    const next = new URLSearchParams(searchParams);
    next.delete('academicYear');
    next.delete('semester');
    setSearchParams(next, { replace: true });
  }

  if (!isAuthorized) {
    return (
      <div
        role='alert'
        className='mx-auto max-w-3xl rounded-card border border-danger/50 bg-raised p-6 shadow-[var(--shadow-card)]'
      >
        <div className='flex items-start gap-3'>
          <ShieldAlert className='mt-0.5 h-5 w-5 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
          <div className='space-y-1'>
            <h1 className='text-lg font-semibold text-fg'>Không có quyền truy cập dashboard này</h1>
            <p className='text-sm text-fg-2'>
              Tài khoản hiện tại không phù hợp với phạm vi thống kê được yêu cầu.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (dashboardQuery.isLoading) {
    return <Feedback loading loadingText='Đang tải dữ liệu tổng quan…' />;
  }

  if (dashboardQuery.isError) {
    return <Feedback error={dashboardQuery.error} onRetry={() => dashboardQuery.refetch()} />;
  }

  if (requestedRole === 'TEACHER') {
    return (
      <TeacherDashboardView
        data={dashboardQuery.data}
        isFetching={dashboardQuery.isFetching}
        onRefresh={() => dashboardQuery.refetch()}
        academicYear={academicYear}
        semester={semester}
        onAcademicYearChange={handleAcademicYearChange}
        onSemesterChange={handleSemesterChange}
        onClearTerm={handleClearTerm}
      />
    );
  }

  return (
    <AdminDashboardView
      data={dashboardQuery.data}
      isFetching={dashboardQuery.isFetching}
      onRefresh={() => dashboardQuery.refetch()}
      academicYear={academicYear}
      semester={semester}
      onAcademicYearChange={handleAcademicYearChange}
      onSemesterChange={handleSemesterChange}
      onClearTerm={handleClearTerm}
    />
  );
}
