import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Filter,
  RefreshCw,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { get } from '../lib/api';
import { cn } from '../lib/cn';
import {
  HISTOGRAM_BUCKETS,
  KpiCard,
  ScoreHistogramChart,
  SegmentedBarChart,
  formatDecimal,
  formatInt,
  formatPercent,
} from './AcademicCharts';
import Button from './ui/Button';
import Feedback from './ui/Feedback';

const RESULT_LABELS = {
  passed: 'Đạt',
  failed: 'Chưa đạt',
  missing: 'Chưa có điểm',
};

export function statsQueryKey(userId, classId) {
  return [userId, 'stats', classId];
}

function getScoreBucket(finalScore) {
  if (finalScore === null || finalScore === undefined) return null;
  const num = Number(finalScore);
  if (!Number.isFinite(num)) return null;
  if (num >= 10) return 10;
  return Math.max(0, Math.min(9, Math.floor(num)));
}

function ResultStatusBadge({ passed }) {
  if (passed === true) {
    return (
      <span className='inline-flex items-center rounded-full border border-success/40 bg-raised px-2.5 py-0.5 text-xs font-medium text-success'>
        Đạt
      </span>
    );
  }
  if (passed === false) {
    return (
      <span className='inline-flex items-center rounded-full border border-danger/40 bg-raised px-2.5 py-0.5 text-xs font-medium text-danger'>
        Chưa đạt
      </span>
    );
  }
  return (
    <span className='inline-flex items-center rounded-full border border-warning/40 bg-canvas px-2.5 py-0.5 text-xs font-medium text-warning-fg'>
      Chưa có điểm
    </span>
  );
}

export default function StatsPanel({ classId }) {
  const { user } = useAuth();
  const isTeacher = user?.role === 'TEACHER';
  const [filter, setFilter] = useState(null);

  useEffect(() => {
    setFilter(null);
  }, [classId, user?.id]);

  const statsQuery = useQuery({
    queryKey: statsQueryKey(user?.id, classId),
    queryFn: () => get(`/classes/${classId}/stats`),
    enabled: Boolean(isTeacher && user?.id && classId),
    refetchOnMount: 'always',
  });

  const stats = statsQuery.data?.stats || null;
  const rows = useMemo(
    () => (isTeacher && Array.isArray(statsQuery.data?.rows) ? statsQuery.data.rows : []),
    [isTeacher, statsQuery.data]
  );

  const filteredRows = useMemo(() => {
    if (!isTeacher) return [];
    if (!filter) return rows;
    if (filter.type === 'bucket') {
      return rows.filter(row => getScoreBucket(row.finalScore) === filter.value);
    }
    if (filter.type === 'result') {
      if (filter.value === 'passed') return rows.filter(row => row.passed === true);
      if (filter.value === 'failed') return rows.filter(row => row.passed === false);
      if (filter.value === 'missing') return rows.filter(row => row.passed === null);
    }
    return rows;
  }, [isTeacher, rows, filter]);

  if (!isTeacher) {
    return (
      <div
        role='alert'
        className='rounded-[16px] border border-danger/50 bg-raised p-6 shadow-[var(--shadow-card)]'
      >
        <div className='flex items-start gap-3'>
          <ShieldAlert className='mt-0.5 h-5 w-5 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
          <div className='space-y-1'>
            <h2 className='text-base font-semibold text-fg'>Không có quyền xem thống kê lớp</h2>
            <p className='text-sm text-fg-2'>
              Tab thống kê và danh sách kết quả học viên chỉ dành cho giảng viên phụ trách lớp.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (statsQuery.isLoading) {
    return <Feedback loading loadingText='Đang tải thống kê lớp học phần…' />;
  }

  if (statsQuery.isError) {
    return <Feedback error={statsQuery.error} onRetry={() => statsQuery.refetch()} />;
  }

  const enrolledCount = Number(stats?.enrolledCount) || 0;
  const missingCount = Number(stats?.missingCount) || 0;
  const completedCount = Number(stats?.completedCount) || 0;
  const passedCount = Number(stats?.passedCount) || 0;
  const failedCount = Number(stats?.failedCount) || 0;
  const attendance = stats?.attendance || { present: 0, absent: 0, excused: 0 };
  const histogram = Array.isArray(stats?.histogram) ? stats.histogram : [];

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

  const activeFilterLabel = filter
    ? filter.type === 'bucket'
      ? `Nhóm điểm ${HISTOGRAM_BUCKETS[filter.value]?.label ?? filter.value}`
      : `Kết quả: ${RESULT_LABELS[filter.value] ?? filter.value}`
    : null;

  function handleSelectBucket(bucketIndex) {
    setFilter(bucketIndex === null ? null : { type: 'bucket', value: bucketIndex });
  }

  function handleSelectResult(resultKey) {
    setFilter(resultKey === null ? null : { type: 'result', value: resultKey });
  }

  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='min-w-0'>
          <h2 className='text-lg font-semibold text-fg'>Thống kê học vụ</h2>
          <p className='text-sm text-fg-2'>
            Tính trên sinh viên đang học và điểm hiện hành của lớp.
          </p>
        </div>
        <Button
          type='button'
          variant='outline'
          size='md'
          icon={RefreshCw}
          loading={statsQuery.isFetching}
          onClick={() => statsQuery.refetch()}
        >
          Làm mới
        </Button>
      </div>

      <div className='grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4'>
        <KpiCard
          label='Sĩ số đang học'
          value={formatInt(enrolledCount)}
          hint={`${formatInt(completedCount)} sinh viên đủ điểm`}
          icon={Users}
        />
        <KpiCard
          label='Thiếu điểm'
          value={formatInt(missingCount)}
          hint='Chưa đủ thành phần để xét đạt'
          icon={AlertTriangle}
          tone={missingCount > 0 ? 'warning' : 'default'}
        />
        <KpiCard
          label='Điểm trung bình'
          value={formatDecimal(stats?.average)}
          hint={
            completedCount > 0
              ? `Tính trên ${formatInt(completedCount)} sinh viên đủ điểm`
              : 'Chưa có sinh viên đủ điểm'
          }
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

      <div className='grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-12'>
        <ScoreHistogramChart
          histogram={histogram}
          selectedBucket={filter?.type === 'bucket' ? filter.value : null}
          onSelectBucket={handleSelectBucket}
          unitLabel='sinh viên'
          title='Phổ điểm tổng kết'
          subtitle='Nhấn cột hoặc phím Enter/Space để lọc danh sách sinh viên theo khoảng điểm.'
          className='lg:col-span-7'
        />

        <div className='space-y-5 lg:col-span-5'>
          <SegmentedBarChart
            title='Kết quả học tập'
            subtitle='Chọn nhóm để lọc danh sách sinh viên bên dưới.'
            items={resultItems}
            selectedKey={filter?.type === 'result' ? filter.value : null}
            onSelectKey={handleSelectResult}
            unitLabel='sinh viên'
          />

          <SegmentedBarChart
            title='Chuyên cần đã ghi nhận'
            subtitle='Tổng hợp tất cả lượt điểm danh đã ghi của sinh viên đang học.'
            items={attendanceItems}
            interactive={false}
            unitLabel='lượt'
          />
        </div>
      </div>

      {isTeacher ? (
        <section
          aria-label='Danh sách sinh viên theo thống kê'
          className='rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'
        >
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='min-w-0'>
              <h3 className='text-base font-semibold text-fg'>Danh sách sinh viên</h3>
              <p aria-live='polite' className='mt-0.5 text-sm text-fg-2 tabular-nums'>
                Hiển thị <strong className='text-fg'>{formatInt(filteredRows.length)}</strong> /
                {' '}
                {formatInt(rows.length)} sinh viên
                {activeFilterLabel ? ` · Đang lọc: ${activeFilterLabel}` : ''}
              </p>
            </div>

            {filter ? (
              <div className='flex flex-wrap items-center gap-2'>
                <span className='inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-hover px-3 py-1 text-xs font-medium text-fg'>
                  <Filter className='h-3.5 w-3.5 text-brand' strokeWidth={1.75} aria-hidden='true' />
                  <span>{activeFilterLabel}</span>
                </span>
                <Button type='button' variant='outline' size='sm' icon={X} onClick={() => setFilter(null)}>
                  Xóa lọc
                </Button>
              </div>
            ) : null}
          </div>

          {rows.length === 0 ? (
            <p className='mt-4 rounded-xl border border-line bg-canvas px-4 py-6 text-center text-sm text-fg-2'>
              Lớp chưa có sinh viên đang học.
            </p>
          ) : filteredRows.length === 0 ? (
            <div className='mt-4 flex flex-col items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-6 text-center'>
              <p className='text-sm text-fg-2'>Không có sinh viên nào thuộc nhóm đang chọn.</p>
              <Button type='button' variant='outline' size='sm' icon={X} onClick={() => setFilter(null)}>
                Xóa lọc để xem tất cả
              </Button>
            </div>
          ) : (
            <>
              <div className='mt-4 space-y-3 md:hidden'>
                {filteredRows.map(row => {
                  const details = Array.isArray(row.details) ? row.details : [];
                  return (
                    <article
                      key={row.enrollmentId}
                      className='rounded-xl border border-line bg-canvas p-3.5'
                    >
                      <div className='flex items-start justify-between gap-2'>
                        <div className='min-w-0'>
                          <p className='text-xs font-semibold text-fg-2 tabular-nums'>
                            {row.student?.code}
                          </p>
                          <p className='text-sm font-semibold text-fg [overflow-wrap:anywhere]'>
                            {row.student?.fullName}
                          </p>
                        </div>
                        <ResultStatusBadge passed={row.passed} />
                      </div>
                      <div className='mt-2.5 flex items-center justify-between border-t border-line pt-2 text-sm'>
                        <span className='text-fg-2'>Điểm tổng kết</span>
                        <span className='font-semibold text-fg tabular-nums'>
                          {row.finalScore === null || row.finalScore === undefined
                            ? 'Chưa có điểm'
                            : formatDecimal(row.finalScore)}
                        </span>
                      </div>
                      {details.length > 0 ? (
                        <ul className='mt-2 flex flex-wrap gap-1.5 text-xs text-fg-2'>
                          {details.map(detail => (
                            <li
                              key={detail.componentId}
                              className='rounded-lg border border-line bg-raised px-2 py-0.5 tabular-nums'
                            >
                              {detail.name}:{' '}
                              <strong className='text-fg'>
                                {detail.value === null || detail.value === undefined
                                  ? '—'
                                  : formatDecimal(detail.value)}
                              </strong>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </article>
                  );
                })}
              </div>

              <div
                role='region'
                aria-label='Bảng điểm thống kê sinh viên'
                className='mt-4 hidden overflow-x-auto md:block'
              >
                <table className='w-full border-collapse text-left text-sm'>
                  <thead>
                    <tr className='border-b border-line text-[13px] text-fg-2'>
                      <th scope='col' className='py-2.5 pr-3 font-medium'>
                        Mã SV
                      </th>
                      <th scope='col' className='px-3 py-2.5 font-medium'>
                        Họ và tên
                      </th>
                      <th scope='col' className='px-3 py-2.5 font-medium'>
                        Thành phần
                      </th>
                      <th scope='col' className='px-3 py-2.5 text-right font-medium'>
                        Tổng kết
                      </th>
                      <th scope='col' className='py-2.5 pl-3 text-right font-medium'>
                        Kết quả
                      </th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-line'>
                    {filteredRows.map(row => {
                      const details = Array.isArray(row.details) ? row.details : [];
                      const enteredCount = details.filter(
                        detail => detail.value !== null && detail.value !== undefined
                      ).length;
                      return (
                        <tr key={row.enrollmentId} className='hover:bg-hover'>
                          <td className='py-2.5 pr-3 font-medium text-fg tabular-nums'>
                            {row.student?.code}
                          </td>
                          <td className='px-3 py-2.5 font-medium text-fg [overflow-wrap:anywhere]'>
                            {row.student?.fullName}
                          </td>
                          <td className='px-3 py-2.5 text-fg-2 tabular-nums'>
                            {details.length > 0 ? (
                              <span>
                                {enteredCount}/{details.length} thành phần
                              </span>
                            ) : (
                              <span>Chưa cấu hình</span>
                            )}
                          </td>
                          <td className='px-3 py-2.5 text-right font-semibold text-fg tabular-nums'>
                            {row.finalScore === null || row.finalScore === undefined
                              ? 'Chưa có điểm'
                              : formatDecimal(row.finalScore)}
                          </td>
                          <td className='py-2.5 pl-3 text-right'>
                            <ResultStatusBadge passed={row.passed} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
