import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FilterX,
  Loader2,
  RotateCcw,
  Save,
  Search,
  XCircle,
} from 'lucide-react';
import { MAX_SEARCH_LENGTH } from '../lib/classes';
import { cn } from '../lib/cn';
import Button from './ui/Button';
import Feedback, { focusFirstInvalid } from './ui/Feedback';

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

const RESULT_FILTERS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'PASSED', label: 'Đạt' },
  { value: 'FAILED', label: 'Chưa đạt' },
  { value: 'MISSING', label: 'Thiếu điểm' },
];

const SKELETON_ROWS = [0, 1, 2, 3, 4];

function normalizeText(value) {
  return String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('vi');
}

export function makeCellKey(enrollmentId, componentId) {
  return `${enrollmentId}:${componentId}`;
}

export function toScaledScore(value) {
  if (value === null || value === undefined) return null;
  let raw;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    raw = Object.is(value, -0) ? '0' : String(value);
  } else if (typeof value === 'string') {
    raw = value.trim().replace(',', '.');
  } else {
    return null;
  }
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) return null;
  const intPart = match[1];
  const fracPart = (match[2] ?? '').replace(/0+$/, '');
  if (fracPart.length > 2) return null;
  const scaled = Number(`${intPart}${fracPart.padEnd(2, '0')}`);
  if (!Number.isSafeInteger(scaled)) return null;
  return scaled;
}

export function formatScoreInputValue(value) {
  if (value === null || value === undefined) return '';
  const scaled = toScaledScore(value);
  if (scaled === null) return '';
  if (scaled === 0) return '0';
  return String(scaled / 100).replace('.', ',');
}

export function formatScoreDisplay(value) {
  if (value === null || value === undefined) return 'Chưa có điểm';
  return scoreFormatter.format(Number(value));
}

export function formatFinalScore(value) {
  if (value === null || value === undefined) return 'Chưa có điểm';
  return finalScoreFormatter.format(Number(value));
}

export function formatWeight(weight) {
  if (weight === null || weight === undefined) return '—';
  return `${weightFormatter.format(Number(weight))}%`;
}

export function parseScoreInput(raw) {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') {
    return { valid: true, value: null, scaled: null, error: null };
  }
  if (!/^\d+(?:[.,]\d+)?$/.test(trimmed)) {
    return {
      valid: false,
      value: null,
      scaled: null,
      error: 'Nhập số từ 0 đến 10 (dùng dấu phẩy hoặc dấu chấm, tối đa 2 chữ số thập phân).',
    };
  }
  const normalized = trimmed.replace(',', '.');
  const [intPart, fracRaw = ''] = normalized.split('.');
  const fracTrimmed = fracRaw.replace(/0+$/, '');
  if (fracTrimmed.length > 2) {
    return {
      valid: false,
      value: null,
      scaled: null,
      error: 'Điểm chỉ được có tối đa 2 chữ số thập phân.',
    };
  }
  const scaled = Number(`${intPart}${fracTrimmed.padEnd(2, '0')}`);
  if (!Number.isSafeInteger(scaled) || scaled < 0 || scaled > 1000) {
    return {
      valid: false,
      value: null,
      scaled: null,
      error: 'Điểm phải nằm trong khoảng từ 0 đến 10.',
    };
  }
  return {
    valid: true,
    value: scaled === 0 ? 0 : scaled / 100,
    scaled,
    error: null,
  };
}

export function computeRowPreview(row, components, draft) {
  if (!Array.isArray(components) || components.length === 0) {
    return { finalScore: null, passed: null, hasMissing: true, hasInvalid: false };
  }
  const detailMap = new Map(
    (Array.isArray(row?.details) ? row.details : []).map(item => [item.componentId, item.value])
  );
  let weightedSum = 0;
  let hasMissing = false;
  let hasInvalid = false;

  for (const component of components) {
    const weightScaled = toScaledScore(component.weight);
    const key = makeCellKey(row.enrollmentId, component.id);
    let valueScaled;
    if (Object.prototype.hasOwnProperty.call(draft, key)) {
      const parsed = parseScoreInput(draft[key]);
      if (!parsed.valid) {
        hasInvalid = true;
        valueScaled = null;
      } else {
        valueScaled = parsed.scaled;
      }
    } else {
      const saved = detailMap.has(component.id) ? detailMap.get(component.id) : null;
      valueScaled = saved === null || saved === undefined ? null : toScaledScore(saved);
    }
    if (weightScaled === null || valueScaled === null) {
      hasMissing = true;
    } else {
      weightedSum += valueScaled * weightScaled;
    }
  }

  if (hasMissing || hasInvalid) {
    return { finalScore: null, passed: null, hasMissing, hasInvalid };
  }

  const finalTenths = Math.floor((weightedSum + 50000) / 100000);
  return {
    finalScore: finalTenths / 10,
    passed: finalTenths >= 50,
    hasMissing: false,
    hasInvalid: false,
  };
}

function ResultBadge({ finalScore, passed }) {
  if (finalScore === null || finalScore === undefined || passed === null || passed === undefined) {
    return (
      <span className='inline-flex items-center gap-1 rounded-full border border-warning/40 bg-canvas px-2.5 py-0.5 text-xs font-medium text-warning-fg whitespace-nowrap'>
        <AlertTriangle className='h-3.5 w-3.5 shrink-0 text-warning' strokeWidth={2} aria-hidden='true' />
        <span>Chưa có điểm</span>
      </span>
    );
  }
  if (passed) {
    return (
      <span className='inline-flex items-center gap-1 rounded-full border border-success/40 bg-raised px-2.5 py-0.5 text-xs font-semibold text-success whitespace-nowrap'>
        <CheckCircle2 className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
        <span>Đạt</span>
      </span>
    );
  }
  return (
    <span className='inline-flex items-center gap-1 rounded-full border border-danger/40 bg-raised px-2.5 py-0.5 text-xs font-semibold text-danger whitespace-nowrap'>
      <XCircle className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
      <span>Chưa đạt</span>
    </span>
  );
}

function GradebookLoadingSkeleton() {
  return (
    <div role='status' aria-live='polite' className='space-y-4'>
      <div className='rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'>
        <div className='flex items-center gap-3 text-sm font-medium text-fg-2'>
          <Loader2
            className='h-5 w-5 shrink-0 text-brand motion-safe:animate-spin'
            strokeWidth={1.75}
            aria-hidden='true'
          />
          <span>Đang tải bảng điểm lớp học phần…</span>
        </div>
        <div className='mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4' aria-hidden='true'>
          {[0, 1, 2, 3].map(item => (
            <div key={item} className='rounded-xl border border-line bg-canvas p-3'>
              <div className='h-3 w-16 rounded bg-line/70 motion-safe:animate-pulse' />
              <div className='mt-2 h-6 w-12 rounded bg-line/80 motion-safe:animate-pulse' />
            </div>
          ))}
        </div>
      </div>

      <div
        className='overflow-hidden rounded-[16px] border border-line bg-raised shadow-[var(--shadow-card)]'
        aria-hidden='true'
      >
        <div className='border-b border-line bg-canvas px-4 py-3'>
          <div className='h-4 w-64 rounded bg-line/70 motion-safe:animate-pulse' />
        </div>
        <div className='divide-y divide-line'>
          {SKELETON_ROWS.map(item => (
            <div key={item} className='flex items-center justify-between gap-4 px-4 py-3.5'>
              <div className='flex items-center gap-4'>
                <div className='h-4 w-24 rounded bg-line/70 motion-safe:animate-pulse' />
                <div className='h-4 w-40 rounded bg-line/80 motion-safe:animate-pulse' />
              </div>
              <div className='flex items-center gap-2'>
                <div className='h-10 w-20 rounded-[10px] bg-line/60 motion-safe:animate-pulse' />
                <div className='h-10 w-20 rounded-[10px] bg-line/60 motion-safe:animate-pulse' />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ScoreEditor({
  components = [],
  rows = [],
  draft = {},
  dirtyEntries = [],
  invalidCells = new Map(),
  savedScoreMap = new Map(),
  loading = false,
  fetching = false,
  error = null,
  onRetry,
  saving = false,
  staleConflict = false,
  onChangeCell,
  onBlurCell,
  onResetCell,
  onSave,
  onDiscard,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [resultFilter, setResultFilter] = useState('all');
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const hasInitializedExpandRef = useRef(false);
  const desktopInputRefs = useRef(new Map());
  const containerRef = useRef(null);
  const searchId = useId();

  const dirtyKeySet = useMemo(() => {
    const set = new Set();
    for (const entry of dirtyEntries) {
      set.add(makeCellKey(entry.enrollmentId, entry.componentId));
    }
    return set;
  }, [dirtyEntries]);

  const invalidCount = invalidCells.size;
  const dirtyCount = dirtyEntries.length;
  const hasUnsavedChanges = dirtyCount > 0 || invalidCount > 0;
  const controlsDisabled = saving || staleConflict;

  const rowPreviews = useMemo(() => {
    const map = new Map();
    for (const row of rows) {
      map.set(row.enrollmentId, computeRowPreview(row, components, draft));
    }
    return map;
  }, [rows, components, draft]);

  const summary = useMemo(() => {
    const stats = { all: rows.length, PASSED: 0, FAILED: 0, MISSING: 0 };
    for (const row of rows) {
      const preview = rowPreviews.get(row.enrollmentId);
      if (!preview || preview.finalScore === null) {
        stats.MISSING += 1;
      } else if (preview.passed) {
        stats.PASSED += 1;
      } else {
        stats.FAILED += 1;
      }
    }
    return stats;
  }, [rows, rowPreviews]);

  const filteredRows = useMemo(() => {
    const keyword = normalizeText(searchQuery);
    return rows.filter(row => {
      const preview = rowPreviews.get(row.enrollmentId);
      if (resultFilter === 'PASSED' && preview?.passed !== true) return false;
      if (resultFilter === 'FAILED' && preview?.passed !== false) return false;
      if (resultFilter === 'MISSING' && preview?.finalScore !== null) return false;
      if (!keyword) return true;
      const code = normalizeText(row.student?.code);
      const fullName = normalizeText(row.student?.fullName);
      return code.includes(keyword) || fullName.includes(keyword);
    });
  }, [rows, rowPreviews, searchQuery, resultFilter]);

  useEffect(() => {
    const validIds = new Set(rows.map(row => row.enrollmentId));
    if (rows.length === 0) {
      hasInitializedExpandRef.current = false;
      setExpandedIds(new Set());
      return;
    }
    if (!hasInitializedExpandRef.current) {
      hasInitializedExpandRef.current = true;
      if (rows.length <= 5) {
        setExpandedIds(new Set(rows.map(row => row.enrollmentId)));
      } else {
        setExpandedIds(new Set([rows[0].enrollmentId]));
      }
      return;
    }
    setExpandedIds(prev => {
      const next = new Set();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [rows]);

  useEffect(() => {
    const activeKeys = new Set();
    for (const row of filteredRows) {
      for (const component of components) {
        activeKeys.add(makeCellKey(row.enrollmentId, component.id));
      }
    }
    for (const [key, node] of desktopInputRefs.current.entries()) {
      if (!activeKeys.has(key) || !node || !node.isConnected) {
        desktopInputRefs.current.delete(key);
      }
    }
  }, [filteredRows, components]);

  const hasFilters = resultFilter !== 'all' || searchQuery.trim().length > 0;
  const allFilteredExpanded =
    filteredRows.length > 0 && filteredRows.every(row => expandedIds.has(row.enrollmentId));

  function clearFilters() {
    setSearchQuery('');
    setResultFilter('all');
  }

  function toggleStudentCard(enrollmentId) {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(enrollmentId)) {
        next.delete(enrollmentId);
      } else {
        next.add(enrollmentId);
      }
      return next;
    });
  }

  function toggleAllMobileCards() {
    if (allFilteredExpanded) {
      setExpandedIds(prev => {
        const next = new Set(prev);
        for (const row of filteredRows) {
          next.delete(row.enrollmentId);
        }
        return next;
      });
    } else {
      setExpandedIds(prev => {
        const next = new Set(prev);
        for (const row of filteredRows) {
          next.add(row.enrollmentId);
        }
        return next;
      });
    }
  }

  function focusDesktopCell(rowIndex, colIndex) {
    if (rowIndex < 0 || rowIndex >= filteredRows.length) return;
    if (colIndex < 0 || colIndex >= components.length) return;
    const targetRow = filteredRows[rowIndex];
    const targetComponent = components[colIndex];
    if (!targetRow || !targetComponent) return;
    const key = makeCellKey(targetRow.enrollmentId, targetComponent.id);
    const node = desktopInputRefs.current.get(key);
    if (!node || !node.isConnected || node.disabled) return;
    node.focus();
    node.select();
  }

  function getCellDisplayValue(enrollmentId, componentId) {
    const key = makeCellKey(enrollmentId, componentId);
    if (Object.prototype.hasOwnProperty.call(draft, key)) {
      return draft[key];
    }
    const saved = savedScoreMap.has(key) ? savedScoreMap.get(key) : null;
    return formatScoreInputValue(saved);
  }

  function createCellKeyDownHandler({ enrollmentId, componentId, rowIndex, colIndex, isDesktop }) {
    const key = makeCellKey(enrollmentId, componentId);
    return event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (Object.prototype.hasOwnProperty.call(draft, key)) {
          onResetCell(enrollmentId, componentId);
        } else {
          event.currentTarget.blur();
        }
        return;
      }

      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        if (controlsDisabled) return;
        if (invalidCount > 0) {
          focusFirstInvalid(containerRef.current || document);
          return;
        }
        if (hasUnsavedChanges) {
          onSave();
        }
        return;
      }

      if (!isDesktop) return;

      if (event.key === 'ArrowUp') {
        event.preventDefault();
        focusDesktopCell(rowIndex - 1, colIndex);
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        focusDesktopCell(rowIndex + 1, colIndex);
        return;
      }
      if (event.key === 'ArrowLeft') {
        const el = event.currentTarget;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        const len = el.value.length;
        const atStart = start === 0 && (end === 0 || end === len);
        if (atStart) {
          event.preventDefault();
          focusDesktopCell(rowIndex, colIndex - 1);
        }
        return;
      }
      if (event.key === 'ArrowRight') {
        const el = event.currentTarget;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        const len = el.value.length;
        const atEnd = end === len && (start === len || start === 0);
        if (atEnd) {
          event.preventDefault();
          focusDesktopCell(rowIndex, colIndex + 1);
        }
      }
    };
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'Escape' && searchQuery) {
      event.preventDefault();
      event.stopPropagation();
      setSearchQuery('');
    }
  }

  if (loading) {
    return <GradebookLoadingSkeleton />;
  }

  if (error) {
    return <Feedback error={error} onRetry={onRetry} />;
  }

  if (components.length === 0) {
    return (
      <Feedback
        empty={{
          title: 'Chưa có cấu hình thành phần điểm',
          description:
            'Cần thiết lập các thành phần điểm có tổng trọng số đúng bằng 100% trước khi nhập điểm cho sinh viên.',
        }}
      />
    );
  }

  if (rows.length === 0) {
    return (
      <Feedback
        empty={{
          title: 'Chưa có sinh viên đang học trong lớp',
          description: 'Chỉ sinh viên đang đăng ký học mới xuất hiện trong bảng điểm lớp học phần này.',
        }}
      />
    );
  }

  return (
    <div ref={containerRef} className='space-y-4'>
      <div className='rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'>
        <div className='flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between'>
          <div className='min-w-0 space-y-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <h3 className='text-base font-semibold text-fg'>Nhập điểm nhanh</h3>
              {fetching ? (
                <span className='inline-flex items-center gap-1.5 text-xs font-medium text-fg-2'>
                  <Loader2 className='h-3.5 w-3.5 text-brand motion-safe:animate-spin' aria-hidden='true' />
                  <span>Đang cập nhật…</span>
                </span>
              ) : null}
            </div>
            <p className='text-[13px] leading-[18px] text-fg-2'>
              Nhập điểm từ 0 đến 10 (hỗ trợ dấu phẩy thập phân, xóa trống để bỏ điểm). Dùng phím mũi tên chuyển ô,
              Enter để lưu nhanh, Escape để hoàn tác ô đang sửa.
            </p>
          </div>
        </div>

        <div className='mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
          <div className='rounded-xl border border-line bg-canvas px-3 py-2.5'>
            <p className='text-xs font-medium text-fg-2'>Đang học</p>
            <p className='mt-1 text-lg font-bold text-fg tabular-nums'>{summary.all}</p>
          </div>
          <div className='rounded-xl border border-line bg-canvas px-3 py-2.5'>
            <p className='text-xs font-medium text-fg-2'>Đạt (&ge; 5,0)</p>
            <p className='mt-1 text-lg font-bold text-success tabular-nums'>{summary.PASSED}</p>
          </div>
          <div className='rounded-xl border border-line bg-canvas px-3 py-2.5'>
            <p className='text-xs font-medium text-fg-2'>Chưa đạt</p>
            <p className='mt-1 text-lg font-bold text-danger tabular-nums'>{summary.FAILED}</p>
          </div>
          <div className='rounded-xl border border-line bg-canvas px-3 py-2.5'>
            <p className='text-xs font-medium text-fg-2'>Thiếu điểm</p>
            <p className='mt-1 text-lg font-bold text-warning-fg tabular-nums'>{summary.MISSING}</p>
          </div>
        </div>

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

          <div className='flex flex-wrap items-center gap-1.5' role='group' aria-label='Lọc theo kết quả học tập'>
            {RESULT_FILTERS.map(option => {
              const active = resultFilter === option.value;
              return (
                <button
                  key={option.value}
                  type='button'
                  aria-pressed={active}
                  onClick={() => setResultFilter(option.value)}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors duration-150',
                    active
                      ? 'border-brand bg-brand text-brand-fg'
                      : 'border-line-2 bg-canvas text-fg hover:bg-hover'
                  )}
                >
                  <span>{option.label}</span>
                  <span className='tabular-nums'>({summary[option.value]})</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {filteredRows.length === 0 ? (
        <Feedback
          empty={{
            title: 'Không tìm thấy sinh viên phù hợp',
            description: 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc kết quả.',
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
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                onClick={toggleAllMobileCards}
                className='md:hidden'
              >
                {allFilteredExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
              </Button>
              {hasFilters ? (
                <Button type='button' variant='ghost' size='sm' icon={FilterX} onClick={clearFilters}>
                  Xóa bộ lọc
                </Button>
              ) : null}
            </div>
          </div>

          <ul className='space-y-3 md:hidden'>
            {filteredRows.map((row, rowIndex) => {
              const studentCode = row.student?.code || '—';
              const studentName = row.student?.fullName || '—';
              const preview = rowPreviews.get(row.enrollmentId) || { finalScore: null, passed: null };
              const isExpanded = expandedIds.has(row.enrollmentId);
              const rowHasDirty = components.some(comp =>
                dirtyKeySet.has(makeCellKey(row.enrollmentId, comp.id))
              );
              const rowHasInvalid = components.some(comp =>
                invalidCells.has(makeCellKey(row.enrollmentId, comp.id))
              );
              const contentId = `mobile-grade-card-${row.enrollmentId}`;

              return (
                <li
                  key={row.enrollmentId}
                  className={cn(
                    'rounded-[16px] border bg-raised shadow-[var(--shadow-card)]',
                    rowHasInvalid
                      ? 'border-danger'
                      : rowHasDirty
                        ? 'border-brand'
                        : 'border-line'
                  )}
                >
                  <button
                    type='button'
                    aria-expanded={isExpanded}
                    aria-controls={contentId}
                    onClick={() => toggleStudentCard(row.enrollmentId)}
                    className='flex min-h-11 w-full items-start justify-between gap-3 rounded-[16px] p-4 text-left transition-colors duration-150 hover:bg-hover'
                  >
                    <div className='min-w-0 flex-1'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <span className='text-xs font-semibold text-fg-2 tabular-nums'>
                          #{rowIndex + 1} · {studentCode}
                        </span>
                        {rowHasInvalid ? (
                          <span className='inline-flex items-center rounded-full border border-danger/50 bg-raised px-2 py-0.5 text-xs font-medium text-danger'>
                            Lỗi nhập
                          </span>
                        ) : rowHasDirty ? (
                          <span className='inline-flex items-center rounded-full border border-brand/40 bg-hover px-2 py-0.5 text-xs font-medium text-fg'>
                            Chưa lưu
                          </span>
                        ) : null}
                      </div>
                      <p className='mt-0.5 text-base font-semibold text-fg [overflow-wrap:anywhere]'>
                        {studentName}
                      </p>
                      <div className='mt-2 flex flex-wrap items-center gap-2'>
                        <span className='text-xs text-fg-2'>
                          Tổng kết:{' '}
                          <strong className='font-semibold text-fg tabular-nums'>
                            {formatFinalScore(preview.finalScore)}
                          </strong>
                        </span>
                        <ResultBadge finalScore={preview.finalScore} passed={preview.passed} />
                      </div>
                    </div>
                    <span className='mt-1 shrink-0 text-fg-2' aria-hidden='true'>
                      {isExpanded ? (
                        <ChevronDown className='h-5 w-5' strokeWidth={1.75} />
                      ) : (
                        <ChevronRight className='h-5 w-5' strokeWidth={1.75} />
                      )}
                    </span>
                  </button>

                  {isExpanded ? (
                    <div id={contentId} className='space-y-3 border-t border-line px-4 pt-3 pb-4'>
                      {components.map((component, colIndex) => {
                        const cellKey = makeCellKey(row.enrollmentId, component.id);
                        const inputId = `mobile-score-${row.enrollmentId}-${component.id}`;
                        const errorId = `${inputId}-error`;
                        const cellValue = getCellDisplayValue(row.enrollmentId, component.id);
                        const cellError = invalidCells.get(cellKey) || null;
                        const isCellDirty = dirtyKeySet.has(cellKey);

                        return (
                          <div key={component.id} className='space-y-1'>
                            <div className='flex items-center justify-between gap-2'>
                              <label
                                htmlFor={inputId}
                                className='min-w-0 text-sm font-medium text-fg [overflow-wrap:anywhere]'
                              >
                                {component.name}
                              </label>
                              <span className='shrink-0 text-xs font-medium text-fg-2 tabular-nums'>
                                {formatWeight(component.weight)}
                              </span>
                            </div>
                            <input
                              id={inputId}
                              type='text'
                              inputMode='decimal'
                              autoComplete='off'
                              spellCheck={false}
                              value={cellValue}
                              disabled={controlsDisabled}
                              placeholder='—'
                              aria-label={`Điểm ${component.name} (${formatWeight(component.weight)}) của ${studentName} (${studentCode})`}
                              aria-invalid={Boolean(cellError)}
                              aria-describedby={cellError ? errorId : undefined}
                              onChange={event => onChangeCell(row.enrollmentId, component.id, event.target.value)}
                              onBlur={() => onBlurCell(row.enrollmentId, component.id)}
                              onKeyDown={createCellKeyDownHandler({
                                enrollmentId: row.enrollmentId,
                                componentId: component.id,
                                rowIndex,
                                colIndex,
                                isDesktop: false,
                              })}
                              className={cn(
                                'min-h-11 w-full rounded-[10px] border bg-canvas px-3 py-2 text-right text-sm font-medium text-fg tabular-nums placeholder:text-fg-2 focus:border-brand',
                                cellError
                                  ? 'border-danger text-danger'
                                  : isCellDirty
                                    ? 'border-brand bg-hover/40'
                                    : 'border-line-2',
                                controlsDisabled && 'cursor-not-allowed opacity-60'
                              )}
                            />
                            {cellError ? (
                              <p id={errorId} role='alert' className='text-xs font-medium text-danger'>
                                {cellError}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <div
            tabIndex={0}
            role='region'
            aria-label='Bảng điểm lớp học phần'
            className='hidden overflow-x-auto rounded-[16px] border border-line bg-raised shadow-[var(--shadow-card)] md:block'
          >
            <table className='w-full min-w-[720px] border-collapse text-left'>
              <thead className='sticky top-0 z-20 border-b border-line bg-canvas text-xs font-semibold text-fg-2'>
                <tr>
                  <th
                    scope='col'
                    className='sticky left-0 z-30 w-32 border-r border-line bg-canvas px-4 py-3'
                  >
                    Mã SV
                  </th>
                  <th
                    scope='col'
                    className='sticky left-32 z-30 min-w-[200px] border-r border-line bg-canvas px-4 py-3'
                  >
                    Họ và tên
                  </th>
                  {components.map(component => (
                    <th key={component.id} scope='col' className='min-w-[124px] px-3 py-3 text-right'>
                      <div className='flex flex-col items-end gap-0.5'>
                        <span className='text-fg [overflow-wrap:anywhere]'>{component.name}</span>
                        <span className='text-[11px] font-medium text-fg-2 tabular-nums'>
                          {formatWeight(component.weight)}
                        </span>
                      </div>
                    </th>
                  ))}
                  <th scope='col' className='w-28 border-l border-line px-4 py-3 text-right'>
                    Tổng kết
                  </th>
                  <th scope='col' className='w-36 px-4 py-3'>
                    Kết quả
                  </th>
                </tr>
              </thead>
              <tbody className='divide-y divide-line'>
                {filteredRows.map((row, rowIndex) => {
                  const studentCode = row.student?.code || '—';
                  const studentName = row.student?.fullName || '—';
                  const preview = rowPreviews.get(row.enrollmentId) || { finalScore: null, passed: null };
                  const rowHasDirty = components.some(comp =>
                    dirtyKeySet.has(makeCellKey(row.enrollmentId, comp.id))
                  );

                  return (
                    <tr
                      key={row.enrollmentId}
                      className={cn(
                        'group transition-colors duration-150 hover:bg-hover',
                        rowHasDirty && 'bg-hover/40'
                      )}
                    >
                      <td
                        className={cn(
                          'sticky left-0 z-10 border-r border-line px-4 py-2.5 font-semibold text-fg tabular-nums transition-colors duration-150 group-hover:bg-hover',
                          rowHasDirty ? 'bg-hover' : 'bg-raised'
                        )}
                      >
                        {studentCode}
                      </td>
                      <td
                        className={cn(
                          'sticky left-32 z-10 border-r border-line px-4 py-2.5 transition-colors duration-150 group-hover:bg-hover',
                          rowHasDirty ? 'bg-hover' : 'bg-raised'
                        )}
                      >
                        <div className='flex flex-wrap items-center gap-1.5'>
                          <span className='font-medium text-fg [overflow-wrap:anywhere]'>{studentName}</span>
                          {rowHasDirty ? (
                            <span className='inline-flex items-center rounded-full border border-brand/40 bg-raised px-2 py-0.5 text-[11px] font-medium text-fg'>
                              Chưa lưu
                            </span>
                          ) : null}
                        </div>
                      </td>
                      {components.map((component, colIndex) => {
                        const cellKey = makeCellKey(row.enrollmentId, component.id);
                        const errorId = `desktop-score-error-${row.enrollmentId}-${component.id}`;
                        const cellValue = getCellDisplayValue(row.enrollmentId, component.id);
                        const cellError = invalidCells.get(cellKey) || null;
                        const isCellDirty = dirtyKeySet.has(cellKey);

                        return (
                          <td key={component.id} className='px-2.5 py-2 align-top'>
                            <div className='flex flex-col items-end gap-1'>
                              <input
                                ref={el => {
                                  if (el) {
                                    desktopInputRefs.current.set(cellKey, el);
                                  } else {
                                    desktopInputRefs.current.delete(cellKey);
                                  }
                                }}
                                type='text'
                                inputMode='decimal'
                                autoComplete='off'
                                spellCheck={false}
                                value={cellValue}
                                disabled={controlsDisabled}
                                placeholder='—'
                                aria-label={`Điểm ${component.name} (${formatWeight(component.weight)}) của ${studentName} (${studentCode})`}
                                aria-invalid={Boolean(cellError)}
                                aria-describedby={cellError ? errorId : undefined}
                                onChange={event => onChangeCell(row.enrollmentId, component.id, event.target.value)}
                                onBlur={() => onBlurCell(row.enrollmentId, component.id)}
                                onKeyDown={createCellKeyDownHandler({
                                  enrollmentId: row.enrollmentId,
                                  componentId: component.id,
                                  rowIndex,
                                  colIndex,
                                  isDesktop: true,
                                })}
                                className={cn(
                                  'min-h-11 w-24 rounded-[10px] border bg-canvas px-2.5 py-1.5 text-right text-sm font-medium text-fg tabular-nums placeholder:text-fg-2 focus:border-brand',
                                  cellError
                                    ? 'border-danger text-danger'
                                    : isCellDirty
                                      ? 'border-brand bg-raised'
                                      : 'border-line-2',
                                  controlsDisabled && 'cursor-not-allowed opacity-60'
                                )}
                              />
                              {cellError ? (
                                <p
                                  id={errorId}
                                  role='alert'
                                  className='max-w-[160px] text-right text-[11px] leading-[15px] font-medium text-danger'
                                >
                                  {cellError}
                                </p>
                              ) : null}
                            </div>
                          </td>
                        );
                      })}
                      <td className='border-l border-line px-4 py-2.5 text-right font-bold tabular-nums'>
                        <span
                          className={cn(
                            preview.finalScore === null
                              ? 'font-normal text-fg-2'
                              : preview.passed
                                ? 'text-success'
                                : 'text-danger'
                          )}
                        >
                          {formatFinalScore(preview.finalScore)}
                        </span>
                      </td>
                      <td className='px-4 py-2.5'>
                        <ResultBadge finalScore={preview.finalScore} passed={preview.passed} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div
        className={cn(
          'sticky bottom-20 z-20 rounded-[16px] border p-3.5 shadow-[var(--shadow-card)] md:bottom-4 sm:p-4',
          invalidCount > 0
            ? 'border-danger bg-raised'
            : hasUnsavedChanges
              ? 'border-brand bg-raised'
              : 'border-line bg-raised/95 backdrop-blur-xs'
        )}
      >
        <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div className='flex items-center gap-2 text-sm' aria-live='polite'>
            {invalidCount > 0 ? (
              <>
                <AlertCircle className='h-4 w-4 shrink-0 text-danger' strokeWidth={2} aria-hidden='true' />
                <span className='font-medium text-danger tabular-nums'>
                  Có <strong>{invalidCount}</strong> ô điểm chưa hợp lệ
                  {dirtyCount > 0 ? ` · ${dirtyCount} ô hợp lệ chưa lưu` : ''}
                </span>
              </>
            ) : hasUnsavedChanges ? (
              <>
                <span className='inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-brand' aria-hidden='true' />
                <span className='font-medium text-fg tabular-nums'>
                  Có <strong>{dirtyCount}</strong> ô điểm chưa lưu
                </span>
              </>
            ) : (
              <>
                <Check className='h-4 w-4 shrink-0 text-success' strokeWidth={2} aria-hidden='true' />
                <span className='text-fg-2'>Tất cả điểm đã được lưu vào bản nháp hiện hành.</span>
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
              disabled={!hasUnsavedChanges || invalidCount > 0 || saving || staleConflict}
              onClick={onSave}
            >
              Lưu bảng điểm
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
