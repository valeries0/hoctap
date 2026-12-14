import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  FileText,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { get } from '../lib/api';
import { cn } from '../lib/cn';
import Button from './ui/Button';
import Feedback from './ui/Feedback';

const scoreFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const finalScoreFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const weightFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const vietnamDateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatScore(value) {
  if (value === null || value === undefined) return 'Chưa có điểm';
  return scoreFormatter.format(Number(value));
}

function formatFinalScore(value) {
  if (value === null || value === undefined) return 'Chưa có điểm';
  return finalScoreFormatter.format(Number(value));
}

function formatWeight(weight) {
  if (weight === null || weight === undefined) return '—';
  return `${weightFormatter.format(Number(weight))}%`;
}

function formatPublishedAt(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = Object.fromEntries(
    vietnamDateTimeFormatter
      .formatToParts(date)
      .filter(part => part.type !== 'literal')
      .map(part => [part.type, part.value])
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

function ResultStatusBadge({ finalScore, passed }) {
  if (finalScore === null || finalScore === undefined || passed === null || passed === undefined) {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-raised px-3 py-1 text-xs font-semibold text-warning-fg'>
        <AlertTriangle className='h-4 w-4 shrink-0 text-warning' strokeWidth={2} aria-hidden='true' />
        <span>Thiếu điểm · Chưa xét đạt</span>
      </span>
    );
  }
  if (passed) {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-raised px-3 py-1 text-xs font-semibold text-success'>
        <CheckCircle2 className='h-4 w-4 shrink-0' strokeWidth={2} aria-hidden='true' />
        <span>Đạt</span>
      </span>
    );
  }
  return (
    <span className='inline-flex items-center gap-1.5 rounded-full border border-danger/40 bg-raised px-3 py-1 text-xs font-semibold text-danger'>
      <XCircle className='h-4 w-4 shrink-0' strokeWidth={2} aria-hidden='true' />
      <span>Chưa đạt</span>
    </span>
  );
}

export default function ResultsPanel({ classId }) {
  const { user } = useAuth();
  const isStudent = user?.role === 'STUDENT';

  const resultsQuery = useQuery({
    queryKey: [user?.id, 'results', classId],
    queryFn: () => get(`/classes/${classId}/results`),
    enabled: Boolean(user?.id && classId && isStudent),
    refetchOnMount: 'always',
  });

  if (!isStudent) {
    return (
      <div
        role='alert'
        className='flex items-start gap-3 rounded-[16px] border border-line bg-raised p-6 shadow-[var(--shadow-card)]'
      >
        <ShieldAlert className='mt-0.5 h-5 w-5 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
        <p className='text-sm text-fg-2'>Chỉ sinh viên đang theo học lớp mới có thể xem kết quả cá nhân.</p>
      </div>
    );
  }

  const publication = resultsQuery.data?.publication ?? null;
  const details = Array.isArray(publication?.details) ? publication.details : [];
  const hasFinalScore = publication !== null && publication.finalScore !== null && publication.finalScore !== undefined;
  const isIncomplete = publication !== null && (!hasFinalScore || publication.passed === null || publication.passed === undefined);
  const isPassed = hasFinalScore && publication.passed === true;
  const isFailed = hasFinalScore && publication.passed === false;
  const missingCount = details.filter(item => item.value === null || item.value === undefined).length;

  return (
    <section aria-label='Kết quả học tập đã công bố' className='space-y-4'>
      <Feedback
        loading={resultsQuery.isLoading}
        loadingText='Đang tải kết quả học tập của bạn…'
        error={resultsQuery.error}
        onRetry={() => resultsQuery.refetch()}
      >
        {!publication ? (
          <div className='rounded-[16px] border border-line bg-raised p-6 text-center shadow-[var(--shadow-card)] sm:p-8'>
            <div className='mx-auto flex max-w-md flex-col items-center gap-3'>
              <span className='flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-canvas text-fg-2'>
                <Clock className='h-5 w-5' strokeWidth={1.75} aria-hidden='true' />
              </span>
              <div className='space-y-1'>
                <h2 className='text-base font-semibold text-fg'>Chưa công bố kết quả</h2>
                <p className='text-sm text-fg-2'>
                  Giảng viên chưa công bố bảng điểm cho lớp học phần này. Khi kết quả được công bố, điểm thành phần và
                  kết quả tổng kết của bạn sẽ hiển thị tại đây.
                </p>
              </div>
              <div className='pt-1'>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  icon={RefreshCw}
                  loading={resultsQuery.isFetching}
                  onClick={() => resultsQuery.refetch()}
                >
                  Kiểm tra lại
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className='space-y-4'>
            <div className='rounded-[16px] border border-line bg-raised p-5 shadow-[var(--shadow-card)] sm:p-6'>
              <div className='flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'>
                <div className='space-y-2'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='inline-flex items-center gap-1.5 text-sm font-medium text-fg-2'>
                      <Award className='h-4 w-4 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
                      <span>Điểm tổng kết đã công bố</span>
                    </span>
                    <ResultStatusBadge finalScore={publication.finalScore} passed={publication.passed} />
                  </div>

                  <p
                    className={cn(
                      'text-3xl font-bold tracking-tight tabular-nums',
                      isPassed ? 'text-success' : isFailed ? 'text-danger' : 'text-fg'
                    )}
                  >
                    {formatFinalScore(publication.finalScore)}
                  </p>

                  <p className='text-[13px] leading-[18px] text-fg-2 tabular-nums'>
                    Công bố lúc {formatPublishedAt(publication.publishedAt)}
                  </p>
                </div>

                <div className='flex shrink-0 items-center'>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    icon={RefreshCw}
                    loading={resultsQuery.isFetching}
                    onClick={() => resultsQuery.refetch()}
                  >
                    Làm mới
                  </Button>
                </div>
              </div>

              {isIncomplete ? (
                <div
                  role='status'
                  className='mt-4 flex items-start gap-2.5 rounded-xl border border-warning/40 bg-canvas px-4 py-3 text-sm text-fg'
                >
                  <AlertTriangle
                    className='mt-0.5 h-5 w-5 shrink-0 text-warning'
                    strokeWidth={1.75}
                    aria-hidden='true'
                  />
                  <p className='min-w-0 flex-1 text-fg-2'>
                    <strong className='font-semibold text-warning-fg'>Thiếu điểm thành phần:</strong>{' '}
                    {missingCount > 0
                      ? `Còn ${missingCount}/${details.length} thành phần chưa có điểm, nên chưa tính điểm tổng kết và chưa xét đạt.`
                      : 'Chưa đủ điểm các thành phần nên chưa tính điểm tổng kết và chưa xét đạt.'}
                  </p>
                </div>
              ) : isFailed ? (
                <p className='mt-4 text-sm text-fg-2'>
                  Điểm tổng kết dưới 5,0 nên kết quả học phần hiện là{' '}
                  <strong className='font-semibold text-danger'>Chưa đạt</strong>.
                </p>
              ) : (
                <p className='mt-4 text-sm text-fg-2'>
                  Điểm tổng kết từ 5,0 trở lên, bạn đã <strong className='font-semibold text-success'>Đạt</strong> học
                  phần này.
                </p>
              )}
            </div>

            <div className='space-y-3'>
              <div className='flex items-center gap-2'>
                <FileText className='h-5 w-5 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
                <h2 className='text-base font-semibold text-fg'>Điểm từng thành phần</h2>
              </div>

              {details.length === 0 ? (
                <Feedback
                  empty={{
                    title: 'Không có chi tiết thành phần điểm',
                    description: 'Bản công bố này chưa có dữ liệu thành phần điểm.',
                  }}
                />
              ) : (
                <>
                  <ul className='space-y-3 md:hidden'>
                    {details.map((item, index) => {
                      const hasScore = item.value !== null && item.value !== undefined;
                      return (
                        <li
                          key={item.componentId || `${item.name}-${index}`}
                          className='flex items-center justify-between gap-3 rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
                        >
                          <div className='min-w-0 space-y-0.5'>
                            <p className='text-sm font-semibold text-fg [overflow-wrap:anywhere]'>{item.name}</p>
                            <p className='text-xs text-fg-2 tabular-nums'>Trọng số: {formatWeight(item.weight)}</p>
                          </div>
                          <div className='shrink-0 text-right'>
                            {hasScore ? (
                              <span className='text-lg font-bold text-fg tabular-nums'>{formatScore(item.value)}</span>
                            ) : (
                              <span className='inline-flex items-center rounded-full border border-warning/40 bg-canvas px-2.5 py-0.5 text-xs font-medium text-warning-fg'>
                                Chưa có điểm
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div
                    tabIndex={0}
                    role='region'
                    aria-label='Bảng điểm thành phần đã công bố'
                    className='hidden overflow-x-auto rounded-[16px] border border-line bg-raised shadow-[var(--shadow-card)] md:block'
                  >
                    <table className='w-full min-w-[480px] border-collapse text-left'>
                      <thead className='border-b border-line bg-canvas text-xs font-semibold text-fg-2'>
                        <tr>
                          <th scope='col' className='px-4 py-3'>
                            Thành phần điểm
                          </th>
                          <th scope='col' className='w-36 px-4 py-3 text-right'>
                            Trọng số
                          </th>
                          <th scope='col' className='w-40 px-4 py-3 text-right'>
                            Điểm
                          </th>
                        </tr>
                      </thead>
                      <tbody className='divide-y divide-line'>
                        {details.map((item, index) => {
                          const hasScore = item.value !== null && item.value !== undefined;
                          return (
                            <tr
                              key={item.componentId || `${item.name}-${index}`}
                              className='transition-colors duration-150 hover:bg-hover'
                            >
                              <td className='px-4 py-3 font-medium text-fg [overflow-wrap:anywhere]'>{item.name}</td>
                              <td className='px-4 py-3 text-right text-fg-2 tabular-nums'>
                                {formatWeight(item.weight)}
                              </td>
                              <td className='px-4 py-3 text-right tabular-nums'>
                                {hasScore ? (
                                  <span className='font-semibold text-fg'>{formatScore(item.value)}</span>
                                ) : (
                                  <span className='inline-flex items-center rounded-full border border-warning/40 bg-canvas px-2.5 py-0.5 text-xs font-medium text-warning-fg'>
                                    Chưa có điểm
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className='border-t border-line bg-canvas/70'>
                        <tr>
                          <th scope='row' colSpan={2} className='px-4 py-3 text-left text-sm font-semibold text-fg'>
                            Tổng kết đã công bố
                          </th>
                          <td className='px-4 py-3 text-right tabular-nums'>
                            <span
                              className={cn(
                                'text-base font-bold',
                                isPassed ? 'text-success' : isFailed ? 'text-danger' : 'text-fg-2'
                              )}
                            >
                              {formatFinalScore(publication.finalScore)}
                            </span>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </Feedback>
    </section>
  );
}
