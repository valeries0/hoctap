import { useId } from 'react';
import { SCORE_BANDS, countInBand } from '../lib/scoreBands';
import { RotateCcw } from 'lucide-react';
import { cn } from '../lib/cn';
import Button from './ui/Button';

const decimalFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const intFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
});

const TONE_STYLES = {
  brand: {
    bar: 'bg-brand',
    dot: 'bg-brand',
    svgFill: 'var(--color-brand)',
    valueText: 'text-brand',
  },
  success: {
    bar: 'bg-success',
    dot: 'bg-success',
    svgFill: 'var(--color-success)',
    valueText: 'text-success',
  },
  danger: {
    bar: 'bg-danger',
    dot: 'bg-danger',
    svgFill: 'var(--color-danger)',
    valueText: 'text-danger',
  },
  warning: {
    bar: 'bg-warning',
    dot: 'bg-warning',
    svgFill: 'var(--color-warning)',
    valueText: 'text-warning-fg',
  },
  neutral: {
    bar: 'bg-line-2',
    dot: 'bg-line-2',
    svgFill: 'var(--color-line-2)',
    valueText: 'text-fg',
  },
};

export function formatDecimal(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return decimalFormatter.format(num);
}

export function formatPercent(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return `${decimalFormatter.format(num)}%`;
}

export function formatInt(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return intFormatter.format(num);
}

export function safePercent(part, total) {
  const p = Number(part);
  const t = Number(total);
  if (!Number.isFinite(p) || !Number.isFinite(t) || t <= 0 || p <= 0) return 0;
  return Math.round((p / t) * 1000) / 10;
}

export function KpiCard({ label, value, hint, icon: Icon, tone = 'default', className }) {
  const valueTone =
    tone === 'success'
      ? 'text-success'
      : tone === 'danger'
        ? 'text-danger'
        : tone === 'warning'
          ? 'text-warning-fg'
          : tone === 'brand'
            ? 'text-brand'
            : 'text-fg';

  return (
    <article
      className={cn(
        'flex min-w-0 flex-col justify-between rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]',
        className
      )}
    >
      <div className='flex items-start justify-between gap-2'>
        <p className='text-[13px] leading-[18px] font-medium text-fg-2'>{label}</p>
        {Icon ? (
          <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-fg-2'>
            <Icon className='h-4 w-4' strokeWidth={1.75} aria-hidden='true' />
          </span>
        ) : null}
      </div>
      <p className={cn('mt-3 text-2xl leading-8 font-bold tracking-tight tabular-nums', valueTone)}>
        {value}
      </p>
      {hint ? <p className='mt-1 text-[13px] leading-[18px] text-fg-2'>{hint}</p> : null}
    </article>
  );
}

export function TermFilterBar({
  terms = [],
  academicYear = '',
  semester = '',
  onAcademicYearChange,
  onSemesterChange,
  onClear,
  className,
}) {
  const yearId = useId();
  const semesterId = useId();
  const termList = Array.isArray(terms) ? terms : [];

  const years = Array.from(new Set(termList.map(term => term.academicYear).filter(Boolean))).sort((a, b) =>
    b.localeCompare(a)
  );

  const semesters = Array.from(
    new Set(
      termList
        .filter(term => !academicYear || term.academicYear === academicYear)
        .map(term => term.semester)
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b, 'vi'));

  const hasFilter = Boolean(academicYear || semester);
  const selectClass =
    'h-11 w-full rounded-input border border-line-2 bg-canvas px-3 text-sm text-fg focus:border-brand disabled:cursor-not-allowed disabled:opacity-60';

  return (
    <section
      aria-label='Bộ lọc năm học và học kỳ'
      className={cn(
        'rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]',
        className
      )}
    >
      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end'>
        <div className='min-w-0 lg:w-52'>
          <label htmlFor={yearId} className='mb-1.5 block text-sm font-medium text-fg'>
            Năm học
          </label>
          <select
            id={yearId}
            value={academicYear}
            onChange={event => onAcademicYearChange?.(event.target.value)}
            className={selectClass}
          >
            <option value=''>Tất cả năm học</option>
            {years.map(year => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>

        <div className='min-w-0 lg:w-52'>
          <label htmlFor={semesterId} className='mb-1.5 block text-sm font-medium text-fg'>
            Học kỳ
          </label>
          <select
            id={semesterId}
            value={semester}
            onChange={event => onSemesterChange?.(event.target.value)}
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

        {hasFilter ? (
          <div className='sm:col-span-2 lg:col-span-1'>
            <Button type='button' variant='outline' size='md' icon={RotateCcw} onClick={onClear}>
              Xóa lọc học kỳ
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function ScoreHistogramChart({
  histogram = [],
  selectedBucket = null,
  onSelectBucket,
  unitLabel = 'sinh viên',
  title = 'Phổ điểm tổng kết',
  subtitle = 'Chọn một cột để lọc danh sách theo khoảng điểm.',
  className,
}) {
  const headingId = useId();
  const counts = SCORE_BANDS.map(band => countInBand(histogram, band));
  const total = counts.reduce((sum, count) => sum + count, 0);
  const maxCount = Math.max(...counts);

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'flex min-w-0 flex-col rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5',
        className
      )}
    >
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div className='min-w-0'>
          <h2 id={headingId} className='text-base font-semibold text-fg'>
            {title}
          </h2>
          <p className='mt-0.5 text-[13px] leading-[18px] text-fg-2'>{subtitle}</p>
        </div>
        <span className='text-[13px] leading-[18px] font-medium text-fg-2 tabular-nums'>
          Tổng đủ điểm: <strong className='text-fg'>{formatInt(total)}</strong>
        </span>
      </div>

      {total === 0 ? (
        <p className='mt-6 rounded-xl border border-line bg-canvas px-4 py-6 text-center text-sm text-fg-2'>
          Chưa có dữ liệu điểm tổng kết để vẽ phổ điểm.
        </p>
      ) : (
        <div className='mt-4 overflow-x-auto'>
          <table className='w-full min-w-[294px] table-fixed border-collapse text-center text-xs tabular-nums sm:text-sm'>
            <caption className='sr-only'>{title} theo số lượng và tỷ lệ {unitLabel} đủ điểm</caption>
            <colgroup span={2} />
            <colgroup span={4} />
            <thead>
              <tr>
                <th scope='colgroup' colSpan={2} className='border-b-2 border-danger bg-danger/10 py-2 text-danger'>
                  Chưa đạt
                </th>
                <th scope='colgroup' colSpan={4} className='border-b-2 border-success bg-success/10 py-2 text-success'>
                  Đạt
                </th>
              </tr>
              <tr className='divide-x divide-line border-b border-line'>
                {SCORE_BANDS.map(band => (
                  <th key={band.range} scope='col' className='py-2 font-semibold'>
                    {band.range}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className='divide-x divide-line border-b border-line'>
                {SCORE_BANDS.map((band, index) => {
                  const count = counts[index];
                  const percent = formatPercent(safePercent(count, total));
                  const isSelected = selectedBucket === index;
                  return (
                    <td key={band.range} className='p-0'>
                      <button
                        type='button'
                        aria-pressed={isSelected}
                        aria-label={`Nhóm điểm ${band.label}: ${formatInt(count)} ${unitLabel} (${percent})`}
                        onClick={() => onSelectBucket?.(isSelected ? null : index)}
                        className={cn(
                          'flex w-full flex-col items-center gap-2 py-3 hover:bg-hover focus-visible:-outline-offset-3',
                          isSelected && 'bg-hover ring-2 ring-brand ring-inset'
                        )}
                      >
                        <span className='text-base font-semibold'>{formatInt(count)}</span>
                        <span className='flex h-32 w-full items-end justify-center sm:h-44 2xl:h-64' aria-hidden='true'>
                          <span
                            className={cn(
                              'w-3/5 max-w-14 rounded-t-md motion-safe:transition-[height]',
                              band.bins[0] >= 5 ? 'bg-success' : 'bg-danger'
                            )}
                            style={{ height: `${(count / maxCount) * 100}%` }}
                          />
                        </span>
                        <span className='w-full border-t border-line pt-2 text-fg-2'>{percent}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function SegmentedBarChart({
  title,
  subtitle,
  items = [],
  selectedKey = null,
  onSelectKey,
  interactive = true,
  emptyText = 'Chưa có dữ liệu.',
  unitLabel = 'mục',
  className,
}) {
  const headingId = useId();
  const normalized = items.map(item => {
    const rawCount = Number(item.count);
    return {
      ...item,
      count: Number.isFinite(rawCount) && rawCount > 0 ? rawCount : 0,
      toneStyle: TONE_STYLES[item.tone] || TONE_STYLES.neutral,
    };
  });
  const total = normalized.reduce((sum, item) => sum + item.count, 0);

  let offsetX = 0;
  const svgSegments = normalized.map(item => {
    const width = total > 0 ? (item.count / total) * 100 : 0;
    const seg = { key: item.key, x: offsetX, width, fill: item.toneStyle.svgFill };
    offsetX += width;
    return seg;
  });

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'flex min-w-0 flex-col rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5',
        className
      )}
    >
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div className='min-w-0'>
          <h2 id={headingId} className='text-base font-semibold text-fg'>
            {title}
          </h2>
          {subtitle ? <p className='mt-0.5 text-[13px] leading-[18px] text-fg-2'>{subtitle}</p> : null}
        </div>
        <span className='text-[13px] leading-[18px] font-medium text-fg-2 tabular-nums'>
          Tổng: <strong className='text-fg'>{formatInt(total)}</strong>
        </span>
      </div>

      <div className='mt-4'>
        <svg
          viewBox='0 0 100 8'
          preserveAspectRatio='none'
          className='h-3 w-full overflow-hidden rounded-full bg-line'
          aria-hidden='true'
        >
          {total > 0 ? (
            svgSegments.map(seg =>
              seg.width > 0 ? (
                <rect
                  key={seg.key}
                  x={seg.x}
                  y={0}
                  width={seg.width}
                  height={8}
                  style={{ fill: seg.fill }}
                />
              ) : null
            )
          ) : (
            <rect x={0} y={0} width={100} height={8} style={{ fill: 'var(--color-line)' }} />
          )}
        </svg>
      </div>

      {normalized.length === 0 ? (
        <p className='mt-4 text-sm text-fg-2'>{emptyText}</p>
      ) : (
        <div className='mt-3 space-y-2'>
          {normalized.map(item => {
            const pct = total > 0 ? safePercent(item.count, total) : 0;
            const isSelected = interactive && selectedKey === item.key;
            const ariaLabel = `${item.label}: ${formatInt(item.count)} ${unitLabel} (${
              total > 0 ? formatPercent(pct) : '—'
            })`;

            const rowContent = (
              <>
                <div className='flex w-full items-center justify-between gap-2'>
                  <span className='flex min-w-0 items-center gap-2 text-sm font-medium text-fg'>
                    <span
                      className={cn('h-2.5 w-2.5 shrink-0 rounded-full', item.toneStyle.dot)}
                      aria-hidden='true'
                    />
                    <span className='truncate'>{item.label}</span>
                  </span>
                  <span className='shrink-0 text-sm font-semibold text-fg tabular-nums'>
                    {formatInt(item.count)}
                    <span className='ml-1.5 text-xs font-normal text-fg-2'>
                      ({total > 0 ? formatPercent(pct) : '—'})
                    </span>
                  </span>
                </div>
                <div className='mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-line' aria-hidden='true'>
                  <div
                    className={cn(
                      'h-full rounded-full motion-safe:transition-[width] motion-safe:duration-150',
                      item.toneStyle.bar
                    )}
                    style={{ width: `${total > 0 ? pct : 0}%` }}
                  />
                </div>
              </>
            );

            if (!interactive) {
              return (
                <div
                  key={item.key}
                  className='rounded-xl border border-line bg-canvas/60 px-3 py-2.5'
                >
                  {rowContent}
                </div>
              );
            }

            return (
              <button
                key={item.key}
                type='button'
                aria-pressed={isSelected}
                aria-label={ariaLabel}
                onClick={() => onSelectKey?.(isSelected ? null : item.key)}
                className={cn(
                  'flex min-h-11 w-full flex-col rounded-xl border px-3 py-2 text-left motion-safe:transition-colors motion-safe:duration-150',
                  isSelected
                    ? 'border-brand bg-hover text-fg ring-2 ring-brand'
                    : 'border-line bg-canvas/60 text-fg hover:border-line-2 hover:bg-hover'
                )}
              >
                {rowContent}
              </button>
            );
          })}
        </div>
      )}

      <div
        role='region'
        aria-label={`Bảng số liệu ${title}`}
        className='mt-4 overflow-x-auto border-t border-line pt-3'
      >
        <table className='w-full min-w-[260px] border-collapse text-left text-sm'>
          <caption className='sr-only'>{`Bảng số liệu tương đương cho ${title}`}</caption>
          <thead>
            <tr className='border-b border-line text-[13px] text-fg-2'>
              <th scope='col' className='py-1.5 pr-3 font-medium'>
                Nhóm
              </th>
              <th scope='col' className='px-3 py-1.5 text-right font-medium'>
                Số lượng
              </th>
              <th scope='col' className='py-1.5 pl-3 text-right font-medium'>
                Tỷ lệ
              </th>
            </tr>
          </thead>
          <tbody className='divide-y divide-line'>
            {normalized.map(item => {
              const pct = total > 0 ? safePercent(item.count, total) : null;
              const isSelected = interactive && selectedKey === item.key;
              return (
                <tr key={item.key} className={cn(isSelected && 'bg-hover')}>
                  <td className='py-1.5 pr-3 text-fg'>{item.label}</td>
                  <td className='px-3 py-1.5 text-right font-medium text-fg tabular-nums'>
                    {formatInt(item.count)}
                  </td>
                  <td className='py-1.5 pl-3 text-right text-fg-2 tabular-nums'>
                    {pct === null ? '—' : formatPercent(pct)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
