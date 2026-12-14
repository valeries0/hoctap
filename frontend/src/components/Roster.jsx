import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FilterX, Search, UserCheck, UserMinus, Users } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { get } from '../lib/api';
import { rosterQueryKey } from '../lib/classes';
import { cn } from '../lib/cn';
import Button from './ui/Button';
import Feedback from './ui/Feedback';

const FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'active', label: 'Đang học' },
  { value: 'withdrawn', label: 'Đã rút (bảo lưu)' },
];

function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function normalizeText(value) {
  return String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('vi');
}

function StatusBadge({ withdrawn }) {
  if (withdrawn) {
    return (
      <span className='inline-flex items-center gap-1 rounded-full border border-warning/40 bg-canvas px-2.5 py-0.5 text-xs font-medium text-warning-fg'>
        <UserMinus className='h-3.5 w-3.5 shrink-0 text-warning' strokeWidth={2} aria-hidden='true' />
        <span>Đã rút · Bảo lưu</span>
      </span>
    );
  }
  return (
    <span className='inline-flex items-center gap-1 rounded-full border border-success/40 bg-raised px-2.5 py-0.5 text-xs font-medium text-success'>
      <UserCheck className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
      <span>Đang học</span>
    </span>
  );
}

export default function Roster({ classId }) {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    setStatusFilter('all');
    setQuery('');
  }, [classId, user?.id]);

  const rosterQuery = useQuery({
    queryKey: rosterQueryKey(user?.id, classId),
    queryFn: () => get(`/classes/${classId}/students`),
    enabled: Boolean(user?.id && classId),
    refetchOnMount: 'always',
  });

  const items = rosterQuery.data?.items || [];
  const activeCount = rosterQuery.data?.enrolledCount ?? items.filter(item => !item.withdrawnAt).length;
  const withdrawnCount = Math.max(0, items.length - activeCount);

  const filteredItems = useMemo(() => {
    const keyword = normalizeText(query);
    return items.filter(item => {
      const isWithdrawn = Boolean(item.withdrawnAt);
      if (statusFilter === 'active' && isWithdrawn) return false;
      if (statusFilter === 'withdrawn' && !isWithdrawn) return false;
      if (!keyword) return true;
      const code = normalizeText(item.student?.code);
      const fullName = normalizeText(item.student?.fullName);
      return code.includes(keyword) || fullName.includes(keyword);
    });
  }, [items, statusFilter, query]);

  const hasFilters = statusFilter !== 'all' || query.trim().length > 0;

  function clearFilters() {
    setStatusFilter('all');
    setQuery('');
  }

  const counts = {
    all: items.length,
    active: activeCount,
    withdrawn: withdrawnCount,
  };

  const emptyState = useMemo(() => {
    if (items.length === 0) {
      return {
        title: 'Chưa có sinh viên nào trong lớp',
        description: 'Khi sinh viên đăng ký lớp học phần này, danh sách đang học và bảo lưu sẽ hiển thị tại đây.',
      };
    }
    return {
      title: 'Không tìm thấy sinh viên phù hợp',
      description: 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.',
      action: (
        <Button type='button' variant='outline' size='md' icon={FilterX} onClick={clearFilters}>
          Xóa bộ lọc
        </Button>
      ),
    };
  }, [items.length]);

  return (
    <section aria-label='Danh sách sinh viên' className='space-y-4'>
      <div className='rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'>
        <div className='flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between'>
          <div className='flex flex-wrap items-center gap-3'>
            <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-hover text-brand'>
              <Users className='h-5 w-5' strokeWidth={1.75} aria-hidden='true' />
            </span>
            <div className='min-w-0'>
              <h2 className='text-base font-semibold text-fg'>Danh sách sinh viên</h2>
              <p className='text-[13px] leading-[18px] text-fg-2 tabular-nums'>
                Đang học: <span className='font-semibold text-fg'>{activeCount}</span> · Đã rút (bảo lưu):{' '}
                <span className='font-semibold text-fg'>{withdrawnCount}</span>
              </p>
            </div>
          </div>

          <div className='flex flex-col gap-3 sm:flex-row sm:items-center'>
            <div className='relative min-w-0 flex-1 sm:w-64'>
              <label htmlFor='roster-search' className='sr-only'>
                Tìm sinh viên theo mã số hoặc họ tên
              </label>
              <Search
                className='pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-2'
                strokeWidth={1.75}
                aria-hidden='true'
              />
              <input
                id='roster-search'
                type='search'
                maxLength={100}
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder='Tìm mã số hoặc họ tên…'
                className='min-h-11 w-full min-w-0 rounded-[10px] border border-line-2 bg-canvas py-2 pr-3 pl-9 text-sm text-fg placeholder:text-fg-2 focus:border-brand'
              />
            </div>

            <div className='flex flex-wrap items-center gap-1.5' role='group' aria-label='Lọc trạng thái sinh viên'>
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
        </div>
      </div>

      <Feedback
        loading={rosterQuery.isLoading}
        loadingText='Đang tải danh sách sinh viên…'
        error={rosterQuery.error}
        empty={filteredItems.length === 0 ? emptyState : false}
        onRetry={() => rosterQuery.refetch()}
      >
        <div className='space-y-3'>
          <div className='flex flex-wrap items-center justify-between gap-2 text-sm text-fg-2'>
            <p className='tabular-nums'>
              Hiển thị <span className='font-semibold text-fg'>{filteredItems.length}</span> trên{' '}
              <span className='font-semibold text-fg'>{items.length}</span> hồ sơ đăng ký
            </p>
            {hasFilters ? (
              <Button type='button' variant='ghost' size='sm' icon={FilterX} onClick={clearFilters}>
                Xóa bộ lọc
              </Button>
            ) : null}
          </div>

          <ul className='space-y-3 md:hidden'>
            {filteredItems.map((member, index) => {
              const isWithdrawn = Boolean(member.withdrawnAt);
              return (
                <li
                  key={member.enrollmentId}
                  className={cn(
                    'rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)]',
                    isWithdrawn && 'opacity-90'
                  )}
                >
                  <div className='flex flex-wrap items-start justify-between gap-2'>
                    <div className='min-w-0 flex-1'>
                      <p className='text-xs font-semibold text-fg-2 tabular-nums'>
                        #{index + 1} · {member.student?.code || '—'}
                      </p>
                      <p className='mt-0.5 text-base font-semibold text-fg [overflow-wrap:anywhere]'>
                        {member.student?.fullName || '—'}
                      </p>
                    </div>
                    <StatusBadge withdrawn={isWithdrawn} />
                  </div>
                  <dl className='mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 text-[13px] leading-[18px]'>
                    <div className='min-w-0'>
                      <dt className='text-fg-2'>Ngày tham gia</dt>
                      <dd className='mt-0.5 font-medium text-fg tabular-nums'>
                        {formatDateTime(member.joinedAt)}
                      </dd>
                    </div>
                    <div className='min-w-0'>
                      <dt className='text-fg-2'>Ngày rút</dt>
                      <dd className='mt-0.5 font-medium text-fg tabular-nums'>
                        {formatDateTime(member.withdrawnAt)}
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>

          <div
            tabIndex={0}
            role='region'
            aria-label='Bảng danh sách sinh viên'
            className='hidden overflow-x-auto rounded-[16px] border border-line bg-raised shadow-[var(--shadow-card)] md:block'
          >
            <table className='w-full min-w-[640px] border-collapse text-left'>
              <thead className='sticky top-0 z-10 border-b border-line bg-canvas text-xs font-semibold text-fg-2'>
                <tr>
                  <th scope='col' className='w-14 px-4 py-3 text-right'>
                    STT
                  </th>
                  <th scope='col' className='px-4 py-3'>
                    Mã sinh viên
                  </th>
                  <th scope='col' className='px-4 py-3'>
                    Họ và tên
                  </th>
                  <th scope='col' className='px-4 py-3'>
                    Trạng thái
                  </th>
                  <th scope='col' className='px-4 py-3'>
                    Ngày tham gia
                  </th>
                  <th scope='col' className='px-4 py-3'>
                    Ngày rút
                  </th>
                </tr>
              </thead>
              <tbody className='divide-y divide-line'>
                {filteredItems.map((member, index) => {
                  const isWithdrawn = Boolean(member.withdrawnAt);
                  return (
                    <tr
                      key={member.enrollmentId}
                      className={cn(
                        'transition-colors duration-150 hover:bg-hover',
                        isWithdrawn && 'bg-canvas/40'
                      )}
                    >
                      <td className='px-4 py-3 text-right text-fg-2 tabular-nums'>{index + 1}</td>
                      <td className='px-4 py-3 font-semibold text-fg tabular-nums'>
                        {member.student?.code || '—'}
                      </td>
                      <td className='px-4 py-3 font-medium text-fg [overflow-wrap:anywhere]'>
                        {member.student?.fullName || '—'}
                      </td>
                      <td className='px-4 py-3'>
                        <StatusBadge withdrawn={isWithdrawn} />
                      </td>
                      <td className='px-4 py-3 text-fg-2 tabular-nums'>{formatDateTime(member.joinedAt)}</td>
                      <td className='px-4 py-3 text-fg-2 tabular-nums'>{formatDateTime(member.withdrawnAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Feedback>
    </section>
  );
}
