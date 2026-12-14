import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, BookOpen, CheckCircle2, FilterX, Plus, Search, UserPlus, X } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import ClassCard from '../components/ClassCard';
import ClassForm from '../components/ClassForm';
import Button from '../components/ui/Button';
import Feedback from '../components/ui/Feedback';
import { errMsg } from '../lib/api';
import {
  MAX_SEARCH_LENGTH,
  formatDate,
  formatSlot,
  useClassesQuery,
  useEnrollMutation,
  useWithdrawMutation,
} from '../lib/classes';

const PAGE_COPY = {
  search: {
    title: 'Tìm lớp học phần',
    subtitle: 'Tìm kiếm theo mã, tên học phần, học kỳ và đăng ký các lớp đang mở.',
    loadingText: 'Đang tải danh mục lớp học phần…',
  },
  mine: {
    title: 'Lớp của tôi',
    subtitle: 'Danh sách các lớp học phần bạn đang theo học.',
    loadingText: 'Đang tải lớp học phần của bạn…',
  },
  teaching: {
    title: 'Lớp giảng dạy',
    subtitle: 'Quản lý các lớp học phần bạn phụ trách và tạo lớp mới.',
    loadingText: 'Đang tải danh sách lớp giảng dạy…',
  },
};

export default function ClassesPage({ mode = 'search' }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = (searchParams.get('q') || '').trim().slice(0, MAX_SEARCH_LENGTH);
  const academicYear = (searchParams.get('academicYear') || '').trim();
  const semester = (searchParams.get('semester') || '').trim();
  const rawIsOpen = searchParams.get('isOpen');
  const isOpen = rawIsOpen === 'true' || rawIsOpen === 'false' ? rawIsOpen : '';

  const [searchInput, setSearchInput] = useState(q);
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingEnroll, setPendingEnroll] = useState(null);
  const [busyClassId, setBusyClassId] = useState(null);
  const [cardErrors, setCardErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const actionLockRef = useRef(false);

  const isStudent = user?.role === 'STUDENT';
  const isMine = mode === 'mine' && isStudent;
  const isTeaching = mode === 'teaching';
  const canCreate = isTeaching && user?.role === 'TEACHER';
  const canEnrollActions = !isTeaching && isStudent;
  const copy = PAGE_COPY[mode] || PAGE_COPY.search;

  const queryFilters = useMemo(
    () => ({
      q,
      academicYear,
      semester,
      isOpen,
      mine: isMine ? 'true' : undefined,
    }),
    [q, academicYear, semester, isOpen, isMine]
  );

  const classesQuery = useClassesQuery(user?.id, queryFilters);
  const enrollMutation = useEnrollMutation(user?.id);
  const withdrawMutation = useWithdrawMutation(user?.id);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    setCardErrors({});
    setNotice(null);
    setCreateOpen(false);
    setPendingEnroll(null);
  }, [mode, user?.id]);

  const items = classesQuery.data?.items || [];
  const terms = classesQuery.data?.terms || [];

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

  const hasFilters = Boolean(q || academicYear || semester || isOpen);

  function updateFilters(patch) {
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

  function handleSearchSubmit(event) {
    event.preventDefault();
    const trimmed = searchInput.trim().slice(0, MAX_SEARCH_LENGTH);
    setSearchInput(trimmed);
    updateFilters({ q: trimmed });
  }

  function handleYearChange(nextYear) {
    if (!nextYear) {
      updateFilters({ academicYear: '' });
      return;
    }
    const nextYearSemesters = new Set(
      terms.filter(term => term.academicYear === nextYear).map(term => term.semester)
    );
    const keepSemester = !semester || nextYearSemesters.size === 0 || nextYearSemesters.has(semester);
    updateFilters({
      academicYear: nextYear,
      semester: keepSemester ? semester : '',
    });
  }

  function clearFilters() {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  function requestEnroll(item) {
    if (!canEnrollActions || actionLockRef.current || !item?.id) return;
    setPendingEnroll(item);
  }

  async function handleConfirmEnroll() {
    if (!pendingEnroll || !canEnrollActions) {
      setPendingEnroll(null);
      return;
    }
    const target = pendingEnroll;
    setPendingEnroll(null);
    await handleEnroll(target);
  }

  async function handleEnroll(item) {
    if (!canEnrollActions || actionLockRef.current || !item?.id) return;
    actionLockRef.current = true;
    setBusyClassId(item.id);
    setNotice(null);
    setCardErrors(prev => {
      if (!prev[item.id]) return prev;
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    try {
      await enrollMutation.mutateAsync(item.id);
      setNotice({
        message: `Đã đăng ký lớp ${item.code} — ${item.name}.`,
        to: `/lop-cua-toi/${item.id}`,
        actionLabel: 'Mở lớp',
      });
    } catch (error) {
      setCardErrors(prev => ({ ...prev, [item.id]: errMsg(error) }));
    } finally {
      actionLockRef.current = false;
      setBusyClassId(null);
    }
  }

  async function handleWithdraw(item) {
    if (!canEnrollActions || actionLockRef.current || !item?.id) return;
    actionLockRef.current = true;
    setBusyClassId(item.id);
    setNotice(null);
    setCardErrors(prev => {
      if (!prev[item.id]) return prev;
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    try {
      await withdrawMutation.mutateAsync(item.id);
      setNotice({
        message: `Đã rút khỏi lớp ${item.code} — ${item.name}. Lịch sử học tập của bạn vẫn được bảo lưu.`,
      });
    } catch (error) {
      setCardErrors(prev => ({ ...prev, [item.id]: errMsg(error) }));
    } finally {
      actionLockRef.current = false;
      setBusyClassId(null);
    }
  }

  function handleClassCreated(created) {
    setCreateOpen(false);
    setNotice({
      message: `Đã tạo lớp ${created.code} — ${created.name}. Lớp mới đang ở trạng thái đóng đăng ký.`,
      to: `/giang-day/lop/${created.id}`,
      actionLabel: 'Quản lý lớp',
    });
  }

  const emptyState = useMemo(() => {
    if (hasFilters) {
      return {
        title: 'Không tìm thấy lớp học phần phù hợp',
        description: 'Thử thay đổi từ khóa hoặc xóa bộ lọc để xem thêm lớp.',
        action: (
          <Button type='button' variant='outline' size='md' icon={FilterX} onClick={clearFilters}>
            Xóa bộ lọc
          </Button>
        ),
      };
    }
    if (mode === 'mine') {
      return {
        title: 'Bạn chưa đăng ký lớp học phần nào',
        description: 'Tìm kiếm các lớp đang mở để đăng ký và theo dõi lịch học của bạn.',
        action: (
          <Button variant='brand' size='md' icon={Search} to='/tim-lop'>
            Tìm lớp học phần
          </Button>
        ),
      };
    }
    if (canCreate) {
      return {
        title: 'Bạn chưa phụ trách lớp học phần nào',
        description: 'Tạo lớp học phần mới để quản lý danh sách sinh viên, điểm danh và bảng điểm.',
        action: (
          <Button type='button' variant='brand' size='md' icon={Plus} onClick={() => setCreateOpen(true)}>
            Tạo lớp học phần
          </Button>
        ),
      };
    }
    return {
      title: 'Chưa có lớp học phần nào',
      description: 'Hiện chưa có lớp học phần nào trong danh mục.',
    };
  }, [hasFilters, mode, canCreate]);

  const selectClass =
    'min-h-11 w-full min-w-0 rounded-[10px] border border-line-2 bg-canvas px-3 py-2 text-sm text-fg focus:border-brand';

  const pendingEnrollSlots = Array.isArray(pendingEnroll?.slots) ? pendingEnroll.slots : [];
  const pendingEnrollRange =
    pendingEnroll?.startsOn && pendingEnroll?.endsOn
      ? `${formatDate(pendingEnroll.startsOn)} – ${formatDate(pendingEnroll.endsOn)}`
      : '';

  return (
    <div className='mx-auto w-full max-w-7xl space-y-5'>
      <header className='flex flex-wrap items-start justify-between gap-3'>
        <div className='min-w-0 space-y-1'>
          <h1>{copy.title}</h1>
          <p className='text-sm text-fg-2'>{copy.subtitle}</p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          {mode === 'search' && isStudent ? (
            <Button variant='outline' size='md' icon={BookOpen} to='/lop-cua-toi'>
              Lớp của tôi
            </Button>
          ) : null}
          {mode === 'mine' && isStudent ? (
            <Button variant='brand' size='md' icon={Search} to='/tim-lop'>
              Tìm thêm lớp
            </Button>
          ) : null}
          {canCreate ? (
            <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
              <Dialog.Trigger asChild>
                <Button type='button' variant='brand' size='md' icon={Plus}>
                  Tạo lớp học phần
                </Button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
                <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[20px] border border-line bg-raised p-5 shadow-[var(--shadow-dialog)] focus:outline-none sm:p-6'>
                  <div className='mb-4 flex items-start justify-between gap-3'>
                    <div className='min-w-0 space-y-1'>
                      <Dialog.Title className='text-xl font-semibold text-fg'>
                        Tạo lớp học phần mới
                      </Dialog.Title>
                      <Dialog.Description className='text-sm text-fg-2'>
                        Nhập thông tin học phần, sĩ số và các ca học trong tuần.
                      </Dialog.Description>
                    </div>
                    <Dialog.Close asChild>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        icon={X}
                        aria-label='Đóng hộp thoại tạo lớp'
                      />
                    </Dialog.Close>
                  </div>
                  <ClassForm
                    onSuccess={handleClassCreated}
                    onCancel={() => setCreateOpen(false)}
                  />
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          ) : null}
        </div>
      </header>

      <section
        aria-label='Tìm kiếm và bộ lọc lớp học phần'
        className='rounded-[16px] border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
      >
        <form onSubmit={handleSearchSubmit} className='space-y-3'>
          <div className='flex flex-col gap-2 sm:flex-row'>
            <div className='relative min-w-0 flex-1'>
              <label htmlFor='classes-search' className='sr-only'>
                Tìm theo mã hoặc tên học phần
              </label>
              <Search
                className='pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-fg-2'
                strokeWidth={1.75}
                aria-hidden='true'
              />
              <input
                id='classes-search'
                type='search'
                maxLength={MAX_SEARCH_LENGTH}
                value={searchInput}
                onChange={event => setSearchInput(event.target.value)}
                placeholder='Tìm theo mã lớp hoặc tên học phần…'
                className='min-h-11 w-full min-w-0 rounded-[10px] border border-line-2 bg-canvas py-2 pr-3 pl-10 text-sm text-fg placeholder:text-fg-2 focus:border-brand'
              />
            </div>
            <Button type='submit' variant='brand' size='md' icon={Search}>
              Tìm kiếm
            </Button>
          </div>

          <div className='grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
            <div className='min-w-0 space-y-1'>
              <label htmlFor='filter-academic-year' className='block text-xs font-medium text-fg-2'>
                Năm học
              </label>
              <select
                id='filter-academic-year'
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
              <label htmlFor='filter-semester' className='block text-xs font-medium text-fg-2'>
                Học kỳ
              </label>
              <select
                id='filter-semester'
                value={semester}
                onChange={event => updateFilters({ semester: event.target.value })}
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

            <div className='min-w-0 space-y-1'>
              <label htmlFor='filter-status' className='block text-xs font-medium text-fg-2'>
                Trạng thái đăng ký
              </label>
              <select
                id='filter-status'
                value={isOpen}
                onChange={event => updateFilters({ isOpen: event.target.value })}
                className={selectClass}
              >
                <option value=''>Tất cả trạng thái</option>
                <option value='true'>Đang mở</option>
                <option value='false'>Đã đóng</option>
              </select>
            </div>

            <div className='flex items-end'>
              {hasFilters ? (
                <Button
                  type='button'
                  variant='outline'
                  size='md'
                  icon={FilterX}
                  onClick={clearFilters}
                  className='w-full'
                >
                  Xóa bộ lọc
                </Button>
              ) : null}
            </div>
          </div>
        </form>
      </section>

      <div aria-live='polite' className='empty:hidden'>
        {notice ? (
          <div className='flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-success/40 bg-raised px-4 py-3 shadow-[var(--shadow-card)]'>
            <p className='flex min-w-0 flex-1 items-start gap-2 text-sm font-medium text-success'>
              <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
              <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{notice.message}</span>
            </p>
            {notice.to ? (
              <Button variant='outline' size='sm' to={notice.to} iconRight={ArrowRight}>
                {notice.actionLabel || 'Xem chi tiết'}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {!classesQuery.isLoading && !classesQuery.isError ? (
        <div className='flex flex-wrap items-center justify-between gap-2 text-sm text-fg-2'>
          <p className='tabular-nums'>
            Hiển thị <span className='font-semibold text-fg'>{items.length}</span> lớp học phần
          </p>
          {classesQuery.isFetching ? (
            <span role='status' aria-live='polite' className='text-xs text-fg-2'>
              Đang cập nhật…
            </span>
          ) : null}
        </div>
      ) : null}

      <Feedback
        loading={classesQuery.isLoading}
        loadingText={copy.loadingText}
        error={classesQuery.error}
        empty={items.length === 0 ? emptyState : false}
        onRetry={() => classesQuery.refetch()}
      >
        <div className='grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 xl:grid-cols-3'>
          {items.map(item => (
            <ClassCard
              key={item.id}
              item={item}
              onEnroll={canEnrollActions ? requestEnroll : undefined}
              onWithdraw={canEnrollActions ? handleWithdraw : undefined}
              busy={busyClassId === item.id}
              error={cardErrors[item.id] || null}
            />
          ))}
        </div>
      </Feedback>

      {canEnrollActions ? (
        <Dialog.Root
          open={Boolean(pendingEnroll)}
          onOpenChange={nextOpen => {
            if (!nextOpen) setPendingEnroll(null);
          }}
        >
          <Dialog.Portal>
            <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
            <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[20px] border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
              {pendingEnroll ? (
                <>
                  <div className='flex items-start justify-between gap-3'>
                    <Dialog.Title className='min-w-0 flex-1 text-lg font-semibold text-fg [overflow-wrap:anywhere]'>
                      Xác nhận đăng ký lớp {pendingEnroll.code}
                    </Dialog.Title>
                    <Dialog.Close asChild>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        icon={X}
                        aria-label='Đóng hộp thoại xác nhận đăng ký'
                      />
                    </Dialog.Close>
                  </div>
                  <Dialog.Description className='mt-2 text-sm text-fg-2 [overflow-wrap:anywhere]'>
                    Bạn muốn đăng ký lớp{' '}
                    <span className='font-medium text-fg [overflow-wrap:anywhere]'>{pendingEnroll.name}</span> (
                    {pendingEnroll.semester} · {pendingEnroll.academicYear})?
                  </Dialog.Description>

                  {pendingEnrollSlots.length > 0 || pendingEnrollRange ? (
                    <div className='mt-4 space-y-1.5 rounded-xl border border-line bg-canvas p-3 text-[13px] leading-[18px] text-fg-2'>
                      {pendingEnrollSlots.length > 0 ? (
                        <div className='space-y-0.5 tabular-nums'>
                          {pendingEnrollSlots.map((slot, index) => (
                            <div key={`${slot.weekday}-${slot.start}-${slot.end}-${index}`} className='text-fg'>
                              {formatSlot(slot)}
                            </div>
                          ))}
                        </div>
                      ) : null}
                      {pendingEnrollRange ? (
                        <div className='tabular-nums'>Khoảng ngày: {pendingEnrollRange}</div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className='mt-6 flex flex-wrap justify-end gap-2'>
                    <Dialog.Close asChild>
                      <Button type='button' variant='outline' size='md'>
                        Hủy
                      </Button>
                    </Dialog.Close>
                    <Button
                      type='button'
                      variant='brand'
                      size='md'
                      icon={UserPlus}
                      disabled={Boolean(busyClassId)}
                      onClick={handleConfirmEnroll}
                    >
                      Xác nhận đăng ký
                    </Button>
                  </div>
                </>
              ) : null}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : null}
    </div>
  );
}
