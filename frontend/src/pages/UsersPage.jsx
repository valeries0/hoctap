import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  RotateCcw,
  Search,
  Shield,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import api, { errMsg, get } from '../lib/api';
import { cn } from '../lib/cn';
import Modal from '../components/ui/Modal';
import AcademicSelect from '../components/AcademicSelect';
import Button from '../components/ui/Button';
import Feedback, { FormField, focusFirstInvalid } from '../components/ui/Feedback';

const MAX_SEARCH_LENGTH = 100;
const VALID_ROLES = new Set(['STUDENT', 'TEACHER', 'ADMIN']);
const VALID_LOCKED = new Set(['true', 'false', 'PENDING', 'REJECTED']);
const CODE_REGEX = /^[A-Za-z0-9_-]{3,32}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_LABELS = {
  STUDENT: 'Sinh viên',
  TEACHER: 'Giảng viên',
  ADMIN: 'Quản trị viên',
};

const INITIAL_CREATE_FORM = {
  code: '',
  fullName: '',
  email: '',
  role: 'TEACHER',
  password: '',
};

const inputClass =
  'h-11 w-full rounded-input border border-line-2 bg-canvas px-3 text-sm text-fg placeholder:text-fg-2 focus:border-brand disabled:cursor-not-allowed disabled:opacity-60';

function parseFilters(searchParams) {
  const rawQ = (searchParams.get('q') || '').trim().slice(0, MAX_SEARCH_LENGTH);
  const rawRole = searchParams.get('role') || '';
  const rawLocked = searchParams.get('locked') || '';
  return {
    q: rawQ,
    role: VALID_ROLES.has(rawRole) ? rawRole : '',
    locked: VALID_LOCKED.has(rawLocked) ? rawLocked : '',
  };
}

function getErrorCode(error) {
  return error?.response?.data?.code || '';
}

function utf8ByteLength(value) {
  return new TextEncoder().encode(value).length;
}

function validateCreateForm(form) {
  const errors = {};
  const code = form.code.trim();
  const fullName = form.fullName.trim();
  const email = form.email.trim();
  const password = form.password;

  if (!CODE_REGEX.test(code)) {
    errors.code = 'Mã số phải gồm 3–32 chữ cái không dấu, chữ số, dấu gạch ngang hoặc gạch dưới.';
  }
  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Họ tên phải có từ 2 đến 100 ký tự.';
  }
  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    errors.email = 'Email không hợp lệ hoặc vượt quá 254 ký tự.';
  }
  if (!['TEACHER', 'ADMIN'].includes(form.role)) {
    errors.role = 'Chỉ được tạo tài khoản giảng viên hoặc quản trị viên.';
  }
  if (!password) {
    errors.password = 'Vui lòng nhập mật khẩu.';
  } else if (Array.from(password).length < 8) {
    errors.password = 'Mật khẩu phải có ít nhất 8 ký tự.';
  } else if (utf8ByteLength(password) > 72) {
    errors.password = 'Mật khẩu không được vượt quá 72 byte UTF-8.';
  }

  return errors;
}

function pickDefaultNextRole(currentRole) {
  if (currentRole === 'STUDENT') return 'TEACHER';
  if (currentRole === 'TEACHER') return 'ADMIN';
  return 'TEACHER';
}

function canResetPassword(item) {
  return (
    item.approval === 'APPROVED' &&
    !item.locked &&
    (item.role === 'STUDENT' || item.role === 'TEACHER')
  );
}

function formatDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('vi-VN');
}

function RoleBadge({ role }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        role === 'ADMIN'
          ? 'border-brand/40 bg-hover text-fg'
          : role === 'TEACHER'
            ? 'border-warning/40 bg-canvas text-warning-fg'
            : 'border-line bg-canvas text-fg-2'
      )}
    >
      {ROLE_LABELS[role] || role}
    </span>
  );
}

function LockStatusBadge({ locked, approval }) {
  if (approval === 'PENDING') return <span className='text-sm font-medium text-brand'>Chờ duyệt</span>;
  if (approval === 'REJECTED') return <span className='text-sm font-medium text-danger'>Đã từ chối</span>;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        locked
          ? 'border-danger/50 bg-raised text-danger'
          : 'border-success/40 bg-raised text-success'
      )}
    >
      {locked ? (
        <Lock className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
      ) : (
        <CheckCircle2 className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
      )}
      <span>{locked ? 'Đã khóa' : 'Hoạt động'}</span>
    </span>
  );
}

export default function UsersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchId = useId();
  const roleFilterId = useId();
  const lockedFilterId = useId();
  const createFormRef = useRef(null);

  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const [qInput, setQInput] = useState(filters.q);
  const [statusMessage, setStatusMessage] = useState('');

  // Dialog tạo tài khoản
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [createErrors, setCreateErrors] = useState({});
  const [createApiError, setCreateApiError] = useState('');

  // Dialog đổi vai trò
  const [roleTarget, setRoleTarget] = useState(null);
  const [nextRole, setNextRole] = useState('TEACHER');
  const [roleError, setRoleError] = useState(null);

  // Dialog khóa / mở khóa
  const [lockTarget, setLockTarget] = useState(null);
  const [lockError, setLockError] = useState(null);

  // Dialog tạo liên kết đặt lại mật khẩu (chỉ lưu state cục bộ, không cache)
  const [resetTarget, setResetTarget] = useState(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetResult, setResetResult] = useState(null);
  const [resetCopied, setResetCopied] = useState(false);
  const resetUrlInputRef = useRef(null);
  const resetSubmittingRef = useRef(false);

  useEffect(() => {
    setQInput(filters.q);
  }, [filters.q]);

  const hasFilters = Boolean(filters.q || filters.role || filters.locked);

  const apiParams = useMemo(() => {
    const params = {};
    if (filters.q) params.q = filters.q;
    if (filters.role) params.role = filters.role;
    if (filters.locked === 'PENDING' || filters.locked === 'REJECTED') {
      params.approval = filters.locked;
    } else if (filters.locked) {
      params.locked = filters.locked;
      params.approval = 'APPROVED';
    }
    return params;
  }, [filters]);

  const usersQuery = useQuery({
    queryKey: [user?.id, 'users', filters],
    queryFn: () => get('/admin/users', apiParams),
    enabled: Boolean(user?.id),
  });

  const items = usersQuery.data?.items || [];
  const pending = items.filter(item => item.approval === 'PENDING');
  const reviewed = items.filter(item => item.approval !== 'PENDING');

  function updateFilterParam(key, value) {
    const next = new URLSearchParams(searchParams);
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (trimmed) {
      next.set(key, trimmed);
    } else {
      next.delete(key);
    }
    setSearchParams(next, { replace: true });
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    updateFilterParam('q', qInput.slice(0, MAX_SEARCH_LENGTH));
  }

  function handleClearFilters() {
    setQInput('');
    setSearchParams({}, { replace: true });
  }

  function invalidateAdminData() {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: [user?.id, 'users'] }),
      queryClient.invalidateQueries({ queryKey: [user?.id, 'dashboard'] }),
      queryClient.invalidateQueries({ queryKey: [user?.id, 'classes'] }),
    ]);
  }

  const createMutation = useMutation({
    mutationFn: payload => api.post('/admin/users', payload).then(res => res.data),
    onSuccess: async created => {
      setCreateOpen(false);
      setCreateForm(INITIAL_CREATE_FORM);
      setCreateErrors({});
      setCreateApiError('');
      setStatusMessage(
        `Đã tạo tài khoản ${created.fullName} (${created.code}) với vai trò ${ROLE_LABELS[created.role] || created.role}.`
      );
      await invalidateAdminData();
    },
    onError: error => {
      const code = getErrorCode(error);
      const message = errMsg(error);
      setCreateApiError(message);
      if (code === 'CODE_TAKEN') {
        setCreateErrors(prev => ({ ...prev, code: message }));
        requestAnimationFrame(() => focusFirstInvalid(createFormRef.current));
      } else if (code === 'EMAIL_TAKEN') {
        setCreateErrors(prev => ({ ...prev, email: message }));
        requestAnimationFrame(() => focusFirstInvalid(createFormRef.current));
      }
    },
  });

  const [review, setReview] = useState(null);
  const approvalMutation = useMutation({
    mutationFn: approval => api.patch('/admin/users/' + review.id, { approval }),
    onSuccess: async ({ data }) => {
      setReview(null);
      setStatusMessage((data.approval === 'APPROVED' ? 'Đã duyệt ' : 'Đã từ chối ') + data.code + '.');
      await invalidateAdminData();
    },
  });

  function reviewButton(item) {
    return <Button size='sm' variant='brand' onClick={() => {
      approvalMutation.reset();
      setReview(item);
    }}>Xét duyệt</Button>;
  }

  const roleMutation = useMutation({
    mutationFn: ({ id, ...data }) => api.patch(`/admin/users/${id}`, data).then(res => res.data),
    onSuccess: async updated => {
      setRoleTarget(null);
      setRoleError(null);
      setStatusMessage(
        `Đã đổi vai trò của ${updated.fullName} (${updated.code}) thành ${ROLE_LABELS[updated.role] || updated.role}. Toàn bộ phiên đăng nhập cũ đã được thu hồi.`
      );
      await invalidateAdminData();
    },
    onError: error => {
      setRoleError({
        code: getErrorCode(error),
        message: errMsg(error),
      });
    },
  });

  const lockMutation = useMutation({
    mutationFn: ({ id, locked }) => api.patch(`/admin/users/${id}`, { locked }).then(res => res.data),
    onSuccess: async updated => {
      setLockTarget(null);
      setLockError(null);
      setStatusMessage(
        updated.locked
          ? `Đã khóa tài khoản ${updated.fullName} (${updated.code}) và thu hồi toàn bộ phiên đăng nhập.`
          : `Đã mở khóa tài khoản ${updated.fullName} (${updated.code}).`
      );
      await invalidateAdminData();
    },
    onError: error => {
      setLockError({
        code: getErrorCode(error),
        message: errMsg(error),
      });
    },
  });

  function handleCreateFieldChange(field, value) {
    setCreateForm(prev => ({ ...prev, [field]: value }));
    if (createErrors[field]) {
      setCreateErrors(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (createApiError) setCreateApiError('');
  }

  function handleCreateSubmit(event) {
    event.preventDefault();
    if (createMutation.isPending) return;
    const errors = validateCreateForm(createForm);
    const facultyId = new FormData(event.currentTarget).get('facultyId');
    if (createForm.role === 'TEACHER' && !facultyId) errors.facultyId = 'Hãy chọn khoa công tác.';
    setCreateErrors(errors);
    setCreateApiError('');
    if (Object.keys(errors).length > 0) {
      requestAnimationFrame(() => focusFirstInvalid(createFormRef.current));
      return;
    }
    createMutation.mutate({
      code: createForm.code.trim().toUpperCase(),
      fullName: createForm.fullName.trim(),
      email: createForm.email.trim().toLowerCase(),
      role: createForm.role,
      ...(facultyId && { facultyId }),
      password: createForm.password,
    });
  }

  function openCreateDialog() {
    setCreateForm(INITIAL_CREATE_FORM);
    setCreateErrors({});
    setCreateApiError('');
    setCreateOpen(true);
  }

  function openRoleDialog(target) {
    setRoleTarget(target);
    setNextRole(pickDefaultNextRole(target.role));
    setRoleError(null);
  }

  function closeRoleDialog() {
    if (roleMutation.isPending) return;
    setRoleTarget(null);
    setRoleError(null);
  }

  function handleRoleSubmit(event) {
    event.preventDefault();
    if (!roleTarget || roleMutation.isPending) return;
    if (nextRole === roleTarget.role) {
      setRoleError({
        code: 'VALIDATION',
        message: 'Hãy chọn vai trò khác với vai trò hiện tại.',
      });
      return;
    }
    setRoleError(null);
    const data = new FormData(event.currentTarget);
    const field = nextRole === 'STUDENT' ? 'majorId' : 'facultyId';
    if (nextRole !== 'ADMIN' && !data.get(field)) {
      setRoleError({ code: 'VALIDATION', message: 'Chọn đơn vị đào tạo phù hợp với vai trò mới.' });
      return;
    }
    roleMutation.mutate({ id: roleTarget.id, role: nextRole, ...(nextRole !== 'ADMIN' && { [field]: data.get(field) }) });
  }

  function openLockDialog(target) {
    setLockTarget(target);
    setLockError(null);
  }

  function closeLockDialog() {
    if (lockMutation.isPending) return;
    setLockTarget(null);
    setLockError(null);
  }

  function handleLockConfirm() {
    if (!lockTarget || lockMutation.isPending) return;
    setLockError(null);
    lockMutation.mutate({ id: lockTarget.id, locked: !lockTarget.locked });
  }

  function openResetDialog(target) {
    setResetTarget(target);
    setResetBusy(false);
    setResetError('');
    setResetResult(null);
    setResetCopied(false);
  }

  function closeResetDialog() {
    if (resetBusy) return;
    setResetTarget(null);
    setResetError('');
    setResetResult(null);
    setResetCopied(false);
  }

  async function handleResetGenerate() {
    if (!resetTarget || resetSubmittingRef.current) return;
    resetSubmittingRef.current = true;
    setResetBusy(true);
    setResetError('');
    setResetCopied(false);
    try {
      const { data } = await api.post(`/admin/users/${resetTarget.id}/password-reset`, {});
      const url = `${window.location.origin}/dat-lai-mat-khau#${data.token}`;
      setResetResult({
        url,
        expiresAt: data.expiresAt,
      });
    } catch (error) {
      setResetError(errMsg(error));
    } finally {
      resetSubmittingRef.current = false;
      setResetBusy(false);
    }
  }

  async function handleCopyResetUrl() {
    if (!resetResult?.url) return;
    setResetError('');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(resetResult.url);
      } else {
        resetUrlInputRef.current?.select();
        if (!document.execCommand('copy')) throw new Error();
      }
      setResetCopied(true);
    } catch {
      resetUrlInputRef.current?.select();
      setResetError('Không thể tự động sao chép. Hãy chọn và sao chép liên kết thủ công.');
    }
  }

  return (
    <div className='w-full space-y-panel'>
      <header className='flex flex-wrap items-start justify-between gap-4'>
        <div className='min-w-0 space-y-1'>
          <h1 className='text-fg'>Quản lý tài khoản</h1>
          <p className='text-sm text-fg-2'>
            Tìm kiếm, cấp tài khoản giảng viên hoặc quản trị viên, đổi vai trò và khóa/mở khóa tài khoản.
          </p>
        </div>
        <Button variant='brand' size='md' icon={UserPlus} onClick={openCreateDialog}>
          Tạo tài khoản
        </Button>
      </header>

      {review && (
        <Modal title='Xét duyệt sinh viên' description='Kiểm tra thông tin trước khi cho phép đăng nhập.'
          busy={approvalMutation.isPending} close={() => setReview(null)}>
          <div className='space-y-1 py-4 [overflow-wrap:anywhere]'>
            <p className='font-semibold'>{review.fullName}</p>
            <p>{review.code}</p>
            <div className='pt-0.5'>
              <RoleBadge role={review.role} />
            </div>
            <p>{review.email}</p>
            <p className='tabular-nums'>SĐT: {review.phone || 'Chưa cập nhật'}</p>
            {review.major?.name && <p>{review.major.name}</p>}
            {approvalMutation.isError && <p role='alert' className='text-danger'>{errMsg(approvalMutation.error)}</p>}
          </div>
          <div className='flex flex-wrap justify-end gap-2'>
            {review.approval === 'PENDING' && <Button variant='outline' disabled={approvalMutation.isPending}
              onClick={() => approvalMutation.mutate('REJECTED')}>Từ chối</Button>}
            <Button variant='brand' disabled={approvalMutation.isPending}
              onClick={() => approvalMutation.mutate('APPROVED')}>Duyệt tài khoản</Button>
          </div>
        </Modal>
      )}
      {statusMessage ? (
        <div
          role='status'
          aria-live='polite'
          className='flex items-start justify-between gap-3 rounded-card border border-success/40 bg-raised px-4 py-3 text-sm text-fg shadow-[var(--shadow-card)]'
        >
          <div className='flex items-start gap-2.5'>
            <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0 text-success' strokeWidth={1.75} aria-hidden='true' />
            <span>{statusMessage}</span>
          </div>
          <Button
            variant='ghost'
            size='icon'
            icon={X}
            aria-label='Đóng thông báo'
            onClick={() => setStatusMessage('')}
          />
        </div>
      ) : null}

      <section
        aria-label='Bộ lọc tài khoản'
        className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
      >
        <form onSubmit={handleSearchSubmit} className='grid gap-3 md:grid-cols-12 md:items-end'>
          <div className='space-y-1.5 md:col-span-5'>
            <label htmlFor={searchId} className='block text-sm font-medium text-fg'>
              Tìm kiếm
            </label>
            <div className='relative flex items-center'>
              <Search
                className='pointer-events-none absolute left-3 h-5 w-5 text-fg-2'
                strokeWidth={1.75}
                aria-hidden='true'
              />
              <input
                id={searchId}
                type='search'
                maxLength={MAX_SEARCH_LENGTH}
                value={qInput}
                onChange={event => setQInput(event.target.value)}
                placeholder='Mã số, họ tên hoặc email…'
                className={cn(inputClass, 'pl-10')}
              />
            </div>
          </div>

          <div className='space-y-1.5 md:col-span-3'>
            <label htmlFor={roleFilterId} className='block text-sm font-medium text-fg'>
              Vai trò
            </label>
            <select
              id={roleFilterId}
              value={filters.role}
              onChange={event => updateFilterParam('role', event.target.value)}
              className={inputClass}
            >
              <option value=''>Tất cả vai trò</option>
              <option value='STUDENT'>Sinh viên</option>
              <option value='TEACHER'>Giảng viên</option>
              <option value='ADMIN'>Quản trị viên</option>
            </select>
          </div>

          <div className='space-y-1.5 md:col-span-2'>
            <label htmlFor={lockedFilterId} className='block text-sm font-medium text-fg'>
              Trạng thái
            </label>
            <select
              id={lockedFilterId}
              value={filters.locked}
              onChange={event => updateFilterParam('locked', event.target.value)}
              className={inputClass}
            >
              <option value=''>Tất cả</option>
              <option value='PENDING'>Chờ duyệt</option>
              <option value='REJECTED'>Đã từ chối</option>
              <option value='false'>Hoạt động</option>
              <option value='true'>Đã khóa</option>
            </select>
          </div>

          <div className='flex flex-wrap items-center gap-2 md:col-span-2 md:justify-end'>
            <Button type='submit' variant='primary' size='md' icon={Search} className='flex-1 md:flex-none'>
              Tìm
            </Button>
            {hasFilters ? (
              <Button
                variant='outline'
                size='md'
                icon={RotateCcw}
                onClick={handleClearFilters}
                aria-label='Xóa bộ lọc'
              >
                Xóa lọc
              </Button>
            ) : null}
          </div>
        </form>
      </section>

      <div className='flex flex-wrap items-center justify-between gap-2 text-sm text-fg-2' aria-live='polite'>
        <p className='flex items-center gap-2'>
          <Users className='h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
          <span>
            Tìm thấy <strong className='font-semibold text-fg tabular-nums'>{items.length}</strong> tài khoản
          </span>
        </p>
        {hasFilters ? <span className='text-[13px] text-fg-2'>Đang áp dụng bộ lọc</span> : null}
      </div>

      {pending.length > 0 && (
        <section aria-label="Chờ duyệt" className="mb-3">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-lg font-semibold text-fg">Chờ duyệt</h2>
            <span
              className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700"
              aria-label={`${pending.length} mục chờ duyệt`}
            >
              {pending.length}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pending.map((item) => (
              <article
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-line bg-raised p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="truncate font-medium text-fg">{item.fullName}</h3>
                  <span className="min-w-0 break-all rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700">
                    {item.code}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <RoleBadge role={item.role} />
                </div>
                <p className="truncate text-sm text-fg-2">{item.email}</p>
                <p className="truncate text-sm text-fg-2 tabular-nums">
                  SĐT: {item.phone || 'Chưa cập nhật'}
                </p>
                {item.major?.name && (
                  <p className="truncate text-sm text-fg-2">{item.major.name}</p>
                )}
                <div className="mt-2">{reviewButton(item)}</div>
              </article>
            ))}
          </div>
        </section>
      )}
      {reviewed.length > 0 && pending.length > 0 && <h2 className='text-lg'>Tài khoản đã xét duyệt</h2>}
      {(!pending.length || reviewed.length > 0) && <Feedback
        loading={usersQuery.isPending}
        error={usersQuery.isError ? usersQuery.error : null}
        onRetry={() => usersQuery.refetch()}
        loadingText='Đang tải danh sách tài khoản…'
        empty={
          !usersQuery.isPending && !usersQuery.isError && items.length === 0
            ? {
                title: hasFilters ? 'Không có tài khoản khớp bộ lọc.' : 'Chưa có tài khoản nào.',
                description: hasFilters
                  ? 'Thử thay đổi từ khóa hoặc xóa bộ lọc để xem toàn bộ danh sách.'
                  : 'Bạn có thể tạo tài khoản giảng viên hoặc quản trị viên mới.',
                action: hasFilters ? (
                  <Button variant='outline' size='md' icon={RotateCcw} onClick={handleClearFilters}>
                    Xóa bộ lọc
                  </Button>
                ) : (
                  <Button variant='brand' size='md' icon={UserPlus} onClick={openCreateDialog}>
                    Tạo tài khoản
                  </Button>
                ),
              }
            : false
        }
      >
        <div
          className='hidden overflow-x-auto rounded-card border border-line bg-raised shadow-[var(--shadow-card)] md:block'
          tabIndex={0}
          role='region'
          aria-label='Bảng danh sách tài khoản'
        >
          <table className='w-full border-collapse text-left'>
            <thead>
              <tr className='border-b border-line bg-canvas text-xs font-semibold tracking-wide text-fg-2 uppercase'>
                <th scope='col' className='px-4 py-3'>
                  Mã số
                </th>
                <th scope='col' className='px-4 py-3'>
                  Họ và tên
                </th>
                <th scope='col' className='px-4 py-3'>
                  Email
                </th>
                <th scope='col' className='px-4 py-3'>
                  Số điện thoại
                </th>
                <th scope='col' className='px-4 py-3'>
                  Vai trò
                </th>
                <th scope='col' className='px-4 py-3'>
                  Trạng thái
                </th>
                <th scope='col' className='px-4 py-3 text-right'>
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className='divide-y divide-line'>
              {reviewed.map(item => {
                const isSelf = item.id === user?.id;
                return (
                  <tr key={item.id} className='hover:bg-hover/60'>
                    <td className='px-4 py-3 font-semibold text-fg tabular-nums whitespace-nowrap'>
                      <div className='flex items-center gap-2'>
                        <span>{item.code}</span>
                        {isSelf ? (
                          <span className='rounded-full border border-brand/40 bg-hover px-2 py-0.5 text-[11px] font-medium text-fg'>
                            Bạn
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className='px-4 py-3 font-medium text-fg'>{item.fullName}</td>
                    <td className='px-4 py-3 text-fg-2 break-all'>{item.email}</td>
                    <td className='px-4 py-3 text-fg-2 tabular-nums whitespace-nowrap'>
                      {item.phone || '—'}
                    </td>
                    <td className='px-4 py-3 whitespace-nowrap'>
                      <RoleBadge role={item.role} />
                    </td>
                    <td className='px-4 py-3 whitespace-nowrap'>
                      <LockStatusBadge locked={item.locked} approval={item.approval} />
                    </td>
                    <td className='px-4 py-3 text-right whitespace-nowrap'>
                      {item.approval !== 'APPROVED' ? reviewButton(item) : (<div className='inline-flex items-center justify-end gap-2'>
                        {canResetPassword(item) ? (
                          <Button
                            variant='outline'
                            size='sm'
                            icon={KeyRound}
                            onClick={() => openResetDialog(item)}
                          >
                            Đặt lại mật khẩu
                          </Button>
                        ) : null}
                        <Button
                          variant='outline'
                          size='sm'
                          icon={Shield}
                          onClick={() => openRoleDialog(item)}
                        >
                          Đổi vai trò
                        </Button>
                        <Button
                          variant={item.locked ? 'outline' : 'danger'}
                          size='sm'
                          icon={item.locked ? Unlock : Lock}
                          onClick={() => openLockDialog(item)}
                        >
                          {item.locked ? 'Mở khóa' : 'Khóa'}
                        </Button>
                      </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className='space-y-3 md:hidden'>
          {reviewed.map(item => {
            const isSelf = item.id === user?.id;
            return (
              <article
                key={item.id}
                className='space-y-3 rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
              >
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <div className='min-w-0 space-y-1'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <span className='rounded-lg border border-line bg-canvas px-2 py-0.5 text-xs font-semibold text-fg tabular-nums'>
                        {item.code}
                      </span>
                      {isSelf ? (
                        <span className='rounded-full border border-brand/40 bg-hover px-2 py-0.5 text-[11px] font-medium text-fg'>
                          Bạn
                        </span>
                      ) : null}
                    </div>
                    <h2 className='text-base font-semibold text-fg [overflow-wrap:anywhere]'>{item.fullName}</h2>
                    <p className='text-sm text-fg-2 break-all'>{item.email}</p>
                    <p className='text-sm text-fg-2 tabular-nums'>SĐT: {item.phone || 'Chưa cập nhật'}</p>
                  </div>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <RoleBadge role={item.role} />
                    <LockStatusBadge locked={item.locked} approval={item.approval} />
                  </div>
                </div>
                {item.approval !== 'APPROVED' ? reviewButton(item) : (<div className='flex flex-wrap items-center gap-2 pt-1'>
                  {canResetPassword(item) ? (
                    <Button
                      variant='outline'
                      size='sm'
                      icon={KeyRound}
                      onClick={() => openResetDialog(item)}
                      className='flex-1'
                    >
                      Đặt lại mật khẩu
                    </Button>
                  ) : null}
                  <Button
                    variant='outline'
                    size='sm'
                    icon={Shield}
                    onClick={() => openRoleDialog(item)}
                    className='flex-1'
                  >
                    Đổi vai trò
                  </Button>
                  <Button
                    variant={item.locked ? 'outline' : 'danger'}
                    size='sm'
                    icon={item.locked ? Unlock : Lock}
                    onClick={() => openLockDialog(item)}
                    className='flex-1'
                  >
                    {item.locked ? 'Mở khóa' : 'Khóa'}
                  </Button>
                </div>
                      )}
              </article>
            );
          })}
        </div>
      </Feedback>}

      {/* Dialog tạo tài khoản */}
      <Dialog.Root
        open={createOpen}
        onOpenChange={nextOpen => {
          if (!nextOpen && createMutation.isPending) return;
          setCreateOpen(nextOpen);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
          <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
            <div className='flex items-start justify-between gap-3'>
              <div>
                <Dialog.Title className='text-lg font-semibold text-fg'>Tạo tài khoản mới</Dialog.Title>
                <Dialog.Description className='mt-1 text-sm text-fg-2'>
                  Cấp tài khoản giảng viên hoặc quản trị viên. Sinh viên tự đăng ký tại trang đăng ký.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <Button
                  variant='ghost'
                  size='icon'
                  icon={X}
                  aria-label='Đóng hộp thoại'
                  disabled={createMutation.isPending}
                />
              </Dialog.Close>
            </div>

            {createApiError ? (
              <div
                role='alert'
                className='mt-4 flex items-start gap-2.5 rounded-xl border border-danger/60 bg-canvas px-3.5 py-2.5 text-sm font-medium text-danger'
              >
                <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                <span>{createApiError}</span>
              </div>
            ) : null}

            <form ref={createFormRef} onSubmit={handleCreateSubmit} noValidate className='mt-5 space-y-4'>
              <FormField
                label='Mã số'
                required
                hint='3–32 ký tự chữ không dấu, số, dấu gạch ngang hoặc gạch dưới.'
                error={createErrors.code}
              >
                <input
                  type='text'
                  value={createForm.code}
                  onChange={event => handleCreateFieldChange('code', event.target.value)}
                  placeholder='VD: GV001'
                  autoComplete='off'
                  disabled={createMutation.isPending}
                  className={inputClass}
                />
              </FormField>

              <FormField label='Họ và tên' required error={createErrors.fullName}>
                <input
                  type='text'
                  value={createForm.fullName}
                  onChange={event => handleCreateFieldChange('fullName', event.target.value)}
                  placeholder='Nguyễn Văn A'
                  autoComplete='name'
                  disabled={createMutation.isPending}
                  className={inputClass}
                />
              </FormField>

              <FormField label='Email' required error={createErrors.email}>
                <input
                  type='email'
                  value={createForm.email}
                  onChange={event => handleCreateFieldChange('email', event.target.value)}
                  placeholder='gv001@hoctap.edu.vn'
                  autoComplete='email'
                  disabled={createMutation.isPending}
                  className={inputClass}
                />
              </FormField>

              <FormField label='Vai trò' required error={createErrors.role}>
                <select
                  value={createForm.role}
                  onChange={event => handleCreateFieldChange('role', event.target.value)}
                  disabled={createMutation.isPending}
                  className={inputClass}
                >
                  <option value='TEACHER'>Giảng viên</option>
                  <option value='ADMIN'>Quản trị viên</option>
                </select>
              </FormField>

              <AcademicSelect role={createForm.role} error={createErrors.facultyId} />
              <FormField
                label='Mật khẩu khởi tạo'
                required
                hint='Ít nhất 8 ký tự và không quá 72 byte UTF-8.'
                error={createErrors.password}
              >
                <input
                  type='password'
                  value={createForm.password}
                  onChange={event => handleCreateFieldChange('password', event.target.value)}
                  autoComplete='new-password'
                  disabled={createMutation.isPending}
                  className={inputClass}
                />
              </FormField>

              <div className='flex flex-wrap justify-end gap-2 pt-2'>
                <Dialog.Close asChild>
                  <Button variant='outline' size='md' disabled={createMutation.isPending}>
                    Hủy
                  </Button>
                </Dialog.Close>
                <Button
                  type='submit'
                  variant='brand'
                  size='md'
                  icon={UserPlus}
                  loading={createMutation.isPending}
                >
                  Tạo tài khoản
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Dialog đổi vai trò */}
      <Dialog.Root
        open={Boolean(roleTarget)}
        onOpenChange={nextOpen => {
          if (!nextOpen) closeRoleDialog();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
          <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
            <div className='flex items-start justify-between gap-3'>
              <div className='min-w-0 flex-1'>
                <Dialog.Title className='text-lg font-semibold text-fg'>Đổi vai trò tài khoản</Dialog.Title>
                {roleTarget ? (
                  <Dialog.Description className='mt-1 text-sm text-fg-2 [overflow-wrap:anywhere]'>
                    Tài khoản <strong className='text-fg'>{roleTarget.fullName}</strong> ({roleTarget.code}) — hiện tại:{' '}
                    <strong className='text-fg'>{ROLE_LABELS[roleTarget.role] || roleTarget.role}</strong>.
                  </Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close asChild>
                <Button
                  variant='ghost'
                  size='icon'
                  icon={X}
                  aria-label='Đóng hộp thoại'
                  disabled={roleMutation.isPending}
                />
              </Dialog.Close>
            </div>

            {roleError ? (
              <div
                role='alert'
                className='mt-4 space-y-2.5 rounded-xl border border-danger/60 bg-canvas p-3.5 text-sm text-danger'
              >
                <div className='flex items-start gap-2.5'>
                  <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                  <div className='space-y-1'>
                    <p className='font-semibold'>
                      {roleError.code === 'SELF_PROTECTED'
                        ? 'Không thể tự thay đổi vai trò'
                        : roleError.code === 'ROLE_IN_USE'
                          ? 'Vai trò đang có dữ liệu ràng buộc'
                          : 'Không thể đổi vai trò'}
                    </p>
                    <p className='text-fg'>{roleError.message}</p>
                    {roleError.code === 'ROLE_IN_USE' && roleTarget?.role === 'TEACHER' ? (
                      <div className='pt-1'>
                        <Button
                          variant='outline'
                          size='sm'
                          to='/quan-tri/lop-hoc-phan'
                          onClick={closeRoleDialog}
                        >
                          Đi tới phân công lớp
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <form onSubmit={handleRoleSubmit} className='mt-4 space-y-4'>
              <FormField
                label='Vai trò mới'
                required
                hint='Đổi vai trò sẽ thu hồi toàn bộ phiên đăng nhập đang hoạt động của tài khoản này.'
              >
                <select
                  value={nextRole}
                  onChange={event => {
                    setNextRole(event.target.value);
                    if (roleError) setRoleError(null);
                  }}
                  disabled={roleMutation.isPending}
                  className={inputClass}
                >
                  <option value='STUDENT'>Sinh viên</option>
                  <option value='TEACHER'>Giảng viên</option>
                  <option value='ADMIN'>Quản trị viên</option>
                </select>
              </FormField>

              <AcademicSelect role={nextRole} />
              <div className='flex flex-wrap justify-end gap-2 pt-2'>
                <Dialog.Close asChild>
                  <Button variant='outline' size='md' disabled={roleMutation.isPending}>
                    Hủy
                  </Button>
                </Dialog.Close>
                <Button
                  type='submit'
                  variant='brand'
                  size='md'
                  icon={Shield}
                  loading={roleMutation.isPending}
                >
                  Lưu vai trò
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Dialog khóa / mở khóa */}
      <Dialog.Root
        open={Boolean(lockTarget)}
        onOpenChange={nextOpen => {
          if (!nextOpen) closeLockDialog();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
          <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
            <div className='flex items-start justify-between gap-3'>
              <div className='min-w-0 flex-1'>
                <Dialog.Title className='text-lg font-semibold text-fg'>
                  {lockTarget?.locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
                </Dialog.Title>
                {lockTarget ? (
                  <Dialog.Description className='mt-1.5 text-sm text-fg-2 [overflow-wrap:anywhere]'>
                    {lockTarget.locked
                      ? `Mở khóa tài khoản ${lockTarget.fullName} (${lockTarget.code}) để người dùng có thể đăng nhập lại?`
                      : `Khóa tài khoản ${lockTarget.fullName} (${lockTarget.code})? Toàn bộ phiên đăng nhập hiện tại sẽ bị thu hồi ngay lập tức; lịch sử học tập và giảng dạy vẫn được giữ nguyên.`}
                  </Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close asChild>
                <Button
                  variant='ghost'
                  size='icon'
                  icon={X}
                  aria-label='Đóng hộp thoại'
                  disabled={lockMutation.isPending}
                />
              </Dialog.Close>
            </div>

            {lockError ? (
              <div
                role='alert'
                className='mt-4 flex items-start gap-2.5 rounded-xl border border-danger/60 bg-canvas p-3.5 text-sm text-danger'
              >
                <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                <div className='space-y-1'>
                  <p className='font-semibold'>
                    {lockError.code === 'SELF_PROTECTED'
                      ? 'Không thể tự khóa tài khoản'
                      : 'Không thể cập nhật trạng thái tài khoản'}
                  </p>
                  <p className='text-fg'>{lockError.message}</p>
                </div>
              </div>
            ) : null}

            <div className='mt-6 flex flex-wrap justify-end gap-2'>
              <Dialog.Close asChild>
                <Button variant='outline' size='md' disabled={lockMutation.isPending}>
                  Hủy
                </Button>
              </Dialog.Close>
              <Button
                variant={lockTarget?.locked ? 'brand' : 'danger'}
                size='md'
                icon={lockTarget?.locked ? Unlock : Lock}
                loading={lockMutation.isPending}
                onClick={handleLockConfirm}
              >
                {lockTarget?.locked ? 'Xác nhận mở khóa' : 'Xác nhận khóa'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {resetTarget && (
        <Modal
          title={resetResult ? 'Liên kết đặt lại mật khẩu' : 'Tạo liên kết đặt lại mật khẩu'}
          description={`${resetTarget.fullName} (${resetTarget.code}) · ${ROLE_LABELS[resetTarget.role]}`}
          close={closeResetDialog}
          busy={resetBusy}
        >
          {!resetResult && (
            <p className='mt-4 text-sm'>
              Liên kết chỉ dùng được một lần trong 15 phút. Tạo liên kết mới sẽ vô hiệu hóa liên kết cũ.
            </p>
          )}
          {resetError ? (
            <div
              role='alert'
              className='mt-4 flex items-start gap-2.5 rounded-xl border border-danger/60 bg-canvas p-3.5 text-sm text-danger'
            >
              <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
              <span>{resetError}</span>
            </div>
          ) : null}

          {resetResult ? (
            <div className='mt-4 space-y-4'>
              <div className='space-y-1.5'>
                <label htmlFor='reset-password-url' className='block text-sm font-medium text-fg'>
                  Đường dẫn đặt lại mật khẩu
                </label>
                <div className='flex items-center gap-2'>
                  <input
                    ref={resetUrlInputRef}
                    id='reset-password-url'
                    type='text'
                    readOnly
                    value={resetResult.url}
                    onFocus={event => event.target.select()}
                    className={cn(inputClass, 'font-mono text-xs')}
                  />
                  <Button
                    type='button'
                    variant='outline'
                    size='md'
                    icon={resetCopied ? Check : Copy}
                    onClick={handleCopyResetUrl}
                    className='shrink-0'
                  >
                    {resetCopied ? 'Đã sao chép' : 'Sao chép'}
                  </Button>
                </div>
              </div>

              {resetResult.expiresAt ? (
                <p className='text-sm text-fg-2'>
                  Hết hạn lúc:{' '}
                  <strong className='font-medium text-fg tabular-nums'>
                    {formatDateTime(resetResult.expiresAt)}
                  </strong>
                </p>
              ) : null}

              <div
                role='note'
                className='rounded-xl border border-warning/40 bg-canvas p-3.5 text-sm text-fg-2'
              >
                Hãy sao chép trước khi đóng và chỉ gửi riêng cho chủ tài khoản.
              </div>

              <div className='flex justify-end pt-2'>
                <Dialog.Close asChild>
                  <Button variant='brand' size='md'>
                    Đóng
                  </Button>
                </Dialog.Close>
              </div>
            </div>
          ) : (
            <div className='mt-6 flex flex-wrap justify-end gap-2'>
              <Dialog.Close asChild>
                <Button variant='outline' size='md' disabled={resetBusy}>
                  Hủy
                </Button>
              </Dialog.Close>
              <Button
                variant='brand'
                size='md'
                icon={KeyRound}
                loading={resetBusy}
                onClick={handleResetGenerate}
              >
                Tạo liên kết
              </Button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
