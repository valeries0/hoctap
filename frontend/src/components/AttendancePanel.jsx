import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  FileCheck2,
  MinusCircle,
  RefreshCw,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import api, { errMsg, get } from '../lib/api';
import { classQueryKey, fetchClass, formatDate, formatWeekday } from '../lib/classes';
import { cn } from '../lib/cn';
import AttendanceQr from './AttendanceQr';
import AttendanceEditor, { formatSessionLabel, weekdayFromDateString } from './AttendanceEditor';
import Button from './ui/Button';
import Feedback, { FormField } from './ui/Feedback';

const VALID_STATUSES = new Set(['PRESENT', 'ABSENT', 'EXCUSED']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function todayVietnamIso() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function clampDateToRange(dateStr, startsOn, endsOn) {
  if (!dateStr) return '';
  if (startsOn && dateStr < startsOn) return startsOn;
  if (endsOn && dateStr > endsOn) return endsOn;
  return dateStr;
}

function sessionsQueryKey(userId, classId) {
  return [userId, 'attendance', classId, 'sessions'];
}

function sessionAttendanceQueryKey(userId, classId, sessionId) {
  return [userId, 'attendance', classId, 'session', sessionId];
}

function myAttendanceQueryKey(userId, classId) {
  return [userId, 'attendance', classId, 'mine'];
}

function applyDraftEntry(prevDraft, row, nextStatus) {
  if (!row || !VALID_STATUSES.has(nextStatus)) return prevDraft;
  const next = { ...prevDraft };
  if (row.status === nextStatus) {
    delete next[row.enrollmentId];
  } else {
    next[row.enrollmentId] = nextStatus;
  }
  return next;
}

function reconcileDraftWithRows(prevDraft, freshRows) {
  const rowMap = new Map(freshRows.map(row => [row.enrollmentId, row]));
  const next = {};
  for (const [enrollmentId, status] of Object.entries(prevDraft)) {
    const row = rowMap.get(enrollmentId);
    if (!row || !VALID_STATUSES.has(status)) continue;
    if (row.status !== status) {
      next[enrollmentId] = status;
    }
  }
  return next;
}

function StudentStatusBadge({ status }) {
  if (status === 'PRESENT') {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-raised px-2.5 py-1 text-xs font-semibold text-success'>
        <CheckCircle2 className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
        <span>Có mặt</span>
      </span>
    );
  }
  if (status === 'ABSENT') {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full border border-danger/40 bg-raised px-2.5 py-1 text-xs font-semibold text-danger'>
        <XCircle className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
        <span>Vắng</span>
      </span>
    );
  }
  if (status === 'EXCUSED') {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-raised px-2.5 py-1 text-xs font-semibold text-warning-fg'>
        <FileCheck2 className='h-3.5 w-3.5 shrink-0 text-warning' strokeWidth={2} aria-hidden='true' />
        <span>Có phép</span>
      </span>
    );
  }
  return (
    <span className='inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-canvas px-2.5 py-1 text-xs font-medium text-fg-2'>
      <MinusCircle className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
      <span>Chưa ghi nhận</span>
    </span>
  );
}

function StudentAttendancePanel({ classId, user }) {
  const myQuery = useQuery({
    queryKey: myAttendanceQueryKey(user?.id, classId),
    queryFn: () => get(`/classes/${classId}/my-attendance`),
    enabled: Boolean(user?.id && classId),
    refetchOnMount: 'always',
  });

  const data = myQuery.data;
  const items = Array.isArray(data?.items) ? data.items : [];
  const present = Number(data?.present) || 0;
  const absent = Number(data?.absent) || 0;
  const excused = Number(data?.excused) || 0;
  const unmarked = Number(data?.unmarked) || 0;

  return (
    <section aria-label='Lịch sử điểm danh của tôi' className='space-y-4'>
      <Feedback
        loading={myQuery.isLoading}
        loadingText='Đang tải lịch sử điểm danh của bạn…'
        error={myQuery.error}
        onRetry={() => myQuery.refetch()}
      >
        <div className='space-y-4'>
          <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
            <div className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'>
              <p className='flex items-center gap-1.5 text-xs font-medium text-fg-2'>
                <CheckCircle2 className='h-4 w-4 shrink-0 text-success' strokeWidth={1.75} aria-hidden='true' />
                <span>Có mặt</span>
              </p>
              <p className='mt-1.5 text-2xl font-bold text-success tabular-nums'>{present}</p>
            </div>
            <div className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'>
              <p className='flex items-center gap-1.5 text-xs font-medium text-fg-2'>
                <XCircle className='h-4 w-4 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
                <span>Vắng</span>
              </p>
              <p className='mt-1.5 text-2xl font-bold text-danger tabular-nums'>{absent}</p>
            </div>
            <div className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'>
              <p className='flex items-center gap-1.5 text-xs font-medium text-fg-2'>
                <FileCheck2 className='h-4 w-4 shrink-0 text-warning' strokeWidth={1.75} aria-hidden='true' />
                <span>Có phép</span>
              </p>
              <p className='mt-1.5 text-2xl font-bold text-warning-fg tabular-nums'>{excused}</p>
            </div>
            <div className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'>
              <p className='flex items-center gap-1.5 text-xs font-medium text-fg-2'>
                <MinusCircle className='h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
                <span>Chưa ghi nhận</span>
              </p>
              <p className='mt-1.5 text-2xl font-bold text-fg tabular-nums'>{unmarked}</p>
            </div>
          </div>

          {items.length === 0 ? (
            <Feedback
              empty={{
                title: 'Chưa có buổi điểm danh nào',
                description: 'Giảng viên chưa tạo buổi học cho lớp học phần này.',
              }}
            />
          ) : (
            <>
              <ul className='space-y-3 md:hidden'>
                {items.map((item, index) => (
                  <li
                    key={item.sessionId}
                    className='flex items-center justify-between gap-3 rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)]'
                  >
                    <div className='min-w-0'>
                      <p className='text-xs font-medium text-fg-2 tabular-nums'>Buổi {index + 1}</p>
                      <p className='mt-0.5 text-sm font-semibold text-fg tabular-nums'>
                        {formatSessionLabel(item.date)}
                      </p>
                    </div>
                    <StudentStatusBadge status={item.status} />
                  </li>
                ))}
              </ul>

              <div
                tabIndex={0}
                role='region'
                aria-label='Bảng lịch sử điểm danh của tôi'
                className='hidden overflow-x-auto rounded-card border border-line bg-raised shadow-[var(--shadow-card)] md:block'
              >
                <table className='w-full min-w-[520px] border-collapse text-left'>
                  <thead className='sticky top-0 z-10 border-b border-line bg-canvas text-xs font-semibold text-fg-2'>
                    <tr>
                      <th scope='col' className='w-20 px-4 py-3 text-right'>
                        Buổi
                      </th>
                      <th scope='col' className='px-4 py-3'>
                        Thứ
                      </th>
                      <th scope='col' className='px-4 py-3'>
                        Ngày học
                      </th>
                      <th scope='col' className='px-4 py-3'>
                        Trạng thái
                      </th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-line'>
                    {items.map((item, index) => {
                      const weekday = weekdayFromDateString(item.date);
                      return (
                        <tr key={item.sessionId} className='transition-colors duration-150 hover:bg-hover'>
                          <td className='px-4 py-3 text-right font-medium text-fg-2 tabular-nums'>{index + 1}</td>
                          <td className='px-4 py-3 text-fg'>
                            {weekday ? formatWeekday(weekday) : '—'}
                          </td>
                          <td className='px-4 py-3 font-medium text-fg tabular-nums'>{formatDate(item.date)}</td>
                          <td className='px-4 py-3'>
                            <StudentStatusBadge status={item.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </Feedback>
    </section>
  );
}

function TeacherAttendancePanel({ classId, user }) {
  const queryClient = useQueryClient();
  const [qrActive, setQrActive] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [newDate, setNewDate] = useState(() => todayVietnamIso());
  const [dateError, setDateError] = useState(null);
  const [draft, setDraft] = useState({});
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [staleConflict, setStaleConflict] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [reloadingConflict, setReloadingConflict] = useState(false);
  const createLockRef = useRef(false);
  const saveLockRef = useRef(false);
  const sessionSelectId = useId();
  const newDateId = useId();

  const classQuery = useQuery({
    queryKey: classQueryKey(user?.id, classId),
    queryFn: () => fetchClass(classId),
    enabled: Boolean(user?.id && classId),
  });

  const course = classQuery.data || null;

  const sessionsQuery = useQuery({
    queryKey: sessionsQueryKey(user?.id, classId),
    queryFn: () => get(`/classes/${classId}/sessions`),
    enabled: Boolean(user?.id && classId),
    refetchOnMount: 'always',
  });

  const sessions = useMemo(
    () => (Array.isArray(sessionsQuery.data?.items) ? sessionsQuery.data.items : []),
    [sessionsQuery.data]
  );

  useEffect(() => {
    setSelectedSessionId(null);
    setDraft({});
    setNotice(null);
    setActionError(null);
    setStaleConflict(null);
    setPendingAction(null);
    setDateError(null);
  }, [classId, user?.id]);

  useEffect(() => {
    if (!course?.startsOn && !course?.endsOn) return;
    setNewDate(prev => clampDateToRange(prev || todayVietnamIso(), course.startsOn, course.endsOn));
  }, [course?.startsOn, course?.endsOn]);

  const activeSessionId = useMemo(() => {
    if (sessions.length === 0) return null;
    if (selectedSessionId && sessions.some(item => item.id === selectedSessionId)) {
      return selectedSessionId;
    }
    return sessions[sessions.length - 1].id;
  }, [sessions, selectedSessionId]);

  const attendanceQuery = useQuery({
    queryKey: sessionAttendanceQueryKey(user?.id, classId, activeSessionId),
    queryFn: () => get(`/classes/${classId}/sessions/${activeSessionId}/attendance`),
    enabled: Boolean(user?.id && classId && activeSessionId),
    refetchInterval: qrActive ? 3000 : false,
    refetchOnMount: 'always',
  });

  const sessionData = attendanceQuery.data?.session || null;
  const rows = useMemo(
    () => (Array.isArray(attendanceQuery.data?.rows) ? attendanceQuery.data.rows : []),
    [attendanceQuery.data]
  );

  const dirtyCount = Object.keys(draft).length;
  const hasUnsavedChanges = dirtyCount > 0;

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    function handleBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  function invalidateRelated() {
    if (!user?.id) return Promise.resolve();
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: [user.id, 'attendance', classId] }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'stats', classId] }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'dashboard'] }),
    ]);
  }

  const createSessionMutation = useMutation({
    mutationFn: date => api.post(`/classes/${classId}/sessions`, { date }).then(res => res.data),
    onSuccess: created => {
      if (user?.id) {
        queryClient.setQueryData(sessionsQueryKey(user.id, classId), prev => {
          const list = Array.isArray(prev?.items) ? prev.items : [];
          if (list.some(item => item.id === created.id)) return prev;
          const nextItems = [...list, created].sort((a, b) => a.date.localeCompare(b.date));
          return { items: nextItems };
        });
      }
      return invalidateRelated();
    },
  });

  const saveAttendanceMutation = useMutation({
    mutationFn: ({ sessionId, version, entries }) =>
      api.put(`/classes/${classId}/sessions/${sessionId}/attendance`, { version, entries }).then(res => res.data),
    onSuccess: (updated, variables) => {
      if (user?.id) {
        queryClient.setQueryData(
          sessionAttendanceQueryKey(user.id, classId, variables.sessionId),
          updated
        );
        if (updated?.session) {
          queryClient.setQueryData(sessionsQueryKey(user.id, classId), prev => {
            const list = Array.isArray(prev?.items) ? prev.items : [];
            return {
              items: list.map(item => (item.id === updated.session.id ? updated.session : item)),
            };
          });
        }
      }
      return invalidateRelated();
    },
  });

  function validateNewSessionDate(value) {
    const trimmed = String(value ?? '').trim();
    if (!trimmed) return 'Vui lòng chọn ngày buổi học.';
    if (!DATE_RE.test(trimmed)) return 'Ngày buổi học không hợp lệ.';
    if (course?.startsOn && trimmed < course.startsOn) {
      return `Ngày buổi học phải từ ${formatDate(course.startsOn)} trở đi.`;
    }
    if (course?.endsOn && trimmed > course.endsOn) {
      return `Ngày buổi học không được sau ${formatDate(course.endsOn)}.`;
    }
    if (sessions.some(item => item.date === trimmed)) {
      return 'Lớp học phần đã có buổi học trong ngày này.';
    }
    return null;
  }

  async function executeCreateSession(date) {
    if (createLockRef.current || createSessionMutation.isPending) return;
    createLockRef.current = true;
    setDateError(null);
    setActionError(null);
    setNotice(null);
    try {
      const created = await createSessionMutation.mutateAsync(date);
      setDraft({});
      setStaleConflict(null);
      setSelectedSessionId(created.id);
      setNotice(`Đã tạo buổi học ngày ${formatDate(created.date)}.`);
    } catch (error) {
      const code = error?.response?.data?.code;
      const message = errMsg(error);
      if (code === 'SESSION_EXISTS' || error?.response?.status === 400) {
        setDateError(message);
      } else {
        setActionError(message);
      }
    } finally {
      createLockRef.current = false;
    }
  }

  function handleCreateSubmit(event) {
    event.preventDefault();
    const validationError = validateNewSessionDate(newDate);
    if (validationError) {
      setDateError(validationError);
      return;
    }
    setDateError(null);
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'create', date: newDate.trim() });
      return;
    }
    void executeCreateSession(newDate.trim());
  }

  function handleSelectSession(nextId) {
    if (!nextId || nextId === activeSessionId) return;
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'select', sessionId: nextId });
      return;
    }
    setDraft({});
    setStaleConflict(null);
    setActionError(null);
    setNotice(null);
    setSelectedSessionId(nextId);
  }

  function handleConfirmPendingAction() {
    const action = pendingAction;
    setPendingAction(null);
    setDraft({});
    setStaleConflict(null);
    setActionError(null);
    setNotice(null);
    if (!action) return;
    if (action.type === 'select') {
      setSelectedSessionId(action.sessionId);
    } else if (action.type === 'create') {
      void executeCreateSession(action.date);
    }
  }

  function handleChangeStatus(enrollmentId, status) {
    if (staleConflict || saveAttendanceMutation.isPending) return;
    const row = rows.find(item => item.enrollmentId === enrollmentId);
    if (!row) return;
    setActionError(null);
    setNotice(null);
    setDraft(prev => applyDraftEntry(prev, row, status));
  }

  function handleMarkUnmarkedPresent() {
    if (staleConflict || saveAttendanceMutation.isPending) return;
    setActionError(null);
    setNotice(null);
    setDraft(prev => {
      const next = { ...prev };
      for (const row of rows) {
        const effective = prev[row.enrollmentId] ?? row.status;
        if (effective === null) {
          next[row.enrollmentId] = 'PRESENT';
        }
      }
      return next;
    });
  }

  function handleDiscard() {
    if (!hasUnsavedChanges || saveAttendanceMutation.isPending) return;
    setDraft({});
    setActionError(null);
    setNotice('Đã hủy các thay đổi điểm danh chưa lưu.');
  }

  async function handleSave(overrideEntry) {
    if (!activeSessionId || !sessionData || staleConflict || saveLockRef.current || saveAttendanceMutation.isPending) {
      return;
    }
    let nextDraft = draft;
    const hasValidOverride =
      overrideEntry &&
      typeof overrideEntry === 'object' &&
      typeof overrideEntry.enrollmentId === 'string' &&
      VALID_STATUSES.has(overrideEntry.status);

    if (hasValidOverride) {
      const row = rows.find(item => item.enrollmentId === overrideEntry.enrollmentId);
      if (row) {
        nextDraft = applyDraftEntry(draft, row, overrideEntry.status);
        setDraft(nextDraft);
      }
    }

    const entries = Object.entries(nextDraft).map(([enrollmentId, status]) => ({
      enrollmentId,
      status,
    }));

    if (entries.length === 0) {
      if (hasValidOverride) {
        setNotice('Đã khôi phục trạng thái ban đầu, không có thay đổi cần lưu.');
      }
      return;
    }

    saveLockRef.current = true;
    setActionError(null);
    setNotice(null);
    try {
      await saveAttendanceMutation.mutateAsync({
        sessionId: activeSessionId,
        version: sessionData.version,
        entries,
      });
      setDraft({});
      setStaleConflict(null);
      setNotice(`Đã lưu điểm danh cho ${entries.length} sinh viên.`);
    } catch (error) {
      const code = error?.response?.data?.code;
      const message = errMsg(error);
      if (code === 'STALE_VERSION') {
        setStaleConflict(message);
      } else {
        setActionError(message);
        if (code === 'INVALID_ENROLLMENT') {
          void attendanceQuery.refetch();
        }
      }
    } finally {
      saveLockRef.current = false;
    }
  }

  async function handleReloadLatest(discardLocalDraft) {
    if (!activeSessionId || reloadingConflict) return;
    setReloadingConflict(true);
    setActionError(null);
    setNotice(null);
    try {
      const [attendanceResult] = await Promise.all([attendanceQuery.refetch(), sessionsQuery.refetch()]);
      const freshRows = Array.isArray(attendanceResult.data?.rows) ? attendanceResult.data.rows : [];
      setStaleConflict(null);
      if (discardLocalDraft) {
        setDraft({});
        setNotice('Đã tải bản điểm danh mới nhất và bỏ các thay đổi nháp.');
      } else {
        setDraft(prev => reconcileDraftWithRows(prev, freshRows));
        setNotice('Đã tải bản điểm danh mới nhất. Kiểm tra lại và nhấn Lưu để áp dụng thay đổi của bạn.');
      }
    } catch (error) {
      setActionError(errMsg(error));
    } finally {
      setReloadingConflict(false);
    }
  }

  const rangeHint = course?.startsOn && course?.endsOn
    ? `Trong khoảng ${formatDate(course.startsOn)} – ${formatDate(course.endsOn)}`
    : undefined;

  const pendingDescription = pendingAction?.type === 'create'
    ? `Buổi học hiện tại có ${dirtyCount} thay đổi chưa lưu. Nếu tiếp tục tạo buổi học ngày ${formatDate(pendingAction.date)}, các thay đổi chưa lưu sẽ bị hủy.`
    : `Buổi học hiện tại có ${dirtyCount} thay đổi chưa lưu. Nếu chuyển sang buổi học khác, các thay đổi chưa lưu sẽ bị hủy.`;

  return (
    <section aria-label='Quản lý điểm danh' className='space-y-4'>
      <div className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'>
        <div className='flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between'>
          <div className='min-w-0 flex-1'>
            <div className='flex items-center gap-2'>
              <Calendar className='h-5 w-5 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
              <h2 className='text-base font-semibold text-fg'>Buổi điểm danh</h2>
            </div>
            {sessions.length > 0 ? (
              <div className='mt-3 max-w-md'>
                <label htmlFor={sessionSelectId} className='block text-sm font-medium text-fg'>
                  Chọn buổi học ({sessions.length} buổi)
                </label>
                <select
                  id={sessionSelectId}
                  value={activeSessionId || ''}
                  onChange={event => handleSelectSession(event.target.value)}
                  disabled={sessionsQuery.isLoading || createSessionMutation.isPending}
                  className='mt-1.5 min-h-11 w-full rounded-input border border-line-2 bg-canvas px-3 py-2 text-sm font-medium text-fg focus:border-brand'
                >
                  {sessions.map((item, index) => (
                    <option key={item.id} value={item.id}>
                      Buổi {index + 1} · {formatSessionLabel(item.date)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className='mt-2 text-sm text-fg-2'>
                Chưa có buổi học nào. Tạo buổi đầu tiên để bắt đầu điểm danh.
              </p>
            )}
          </div>

          <form
            onSubmit={handleCreateSubmit}
            noValidate
            className='flex flex-col gap-2 sm:flex-row sm:items-start'
          >
            <FormField
              htmlFor={newDateId}
              label='Tạo buổi học mới'
              hint={rangeHint}
              error={dateError}
              className='sm:min-w-[220px]'
            >
              <input
                id={newDateId}
                type='date'
                value={newDate}
                min={course?.startsOn || undefined}
                max={course?.endsOn || undefined}
                onChange={event => {
                  setNewDate(event.target.value);
                  if (dateError) setDateError(null);
                }}
                disabled={createSessionMutation.isPending}
                className='min-h-11 w-full rounded-input border border-line-2 bg-canvas px-3 py-2 text-sm text-fg tabular-nums focus:border-brand'
              />
            </FormField>
            <div className='sm:pt-6'>
              <Button
                type='submit'
                variant='brand'
                size='md'
                icon={CalendarPlus}
                loading={createSessionMutation.isPending}
                disabled={createSessionMutation.isPending}
                className='w-full sm:w-auto'
              >
                Tạo buổi
              </Button>
            </div>
          </form>
        </div>
        {sessionData && (
          <AttendanceQr
            key={sessionData.id}
            session={sessionData}
            classId={classId}
            rows={rows}
            disabled={hasUnsavedChanges || Boolean(staleConflict) || saveAttendanceMutation.isPending}
            onActive={setQrActive}
          />
        )}
      </div>

      <div aria-live='polite' className='empty:hidden'>
        {notice ? (
          <div className='flex items-start gap-2 rounded-card border border-success/40 bg-raised px-4 py-3 text-sm font-medium text-success shadow-[var(--shadow-card)]'>
            <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
            <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{notice}</span>
          </div>
        ) : null}
      </div>

      {staleConflict ? (
        <div
          role='alert'
          className='rounded-card border border-warning bg-raised p-4 shadow-[var(--shadow-card)]'
        >
          <div className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
            <div className='flex items-start gap-3'>
              <AlertTriangle
                className='mt-0.5 h-5 w-5 shrink-0 text-warning'
                strokeWidth={1.75}
                aria-hidden='true'
              />
              <div className='min-w-0 space-y-1'>
                <p className='text-sm font-semibold text-warning-fg'>Dữ liệu điểm danh đã có phiên bản mới</p>
                <p className='text-sm text-fg-2 [overflow-wrap:anywhere]'>{staleConflict}</p>
              </div>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                type='button'
                variant='brand'
                size='sm'
                icon={RefreshCw}
                loading={reloadingConflict}
                disabled={reloadingConflict}
                onClick={() => handleReloadLatest(false)}
              >
                Tải bản mới nhất
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={reloadingConflict}
                onClick={() => handleReloadLatest(true)}
              >
                Bỏ nháp và tải lại
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {actionError ? (
        <div
          role='alert'
          className='flex items-start gap-2 rounded-card border border-danger/50 bg-raised px-4 py-3 text-sm font-medium text-danger shadow-[var(--shadow-card)]'
        >
          <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
          <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{actionError}</span>
        </div>
      ) : null}

      <Feedback
        loading={sessionsQuery.isLoading}
        loadingText='Đang tải danh sách buổi học…'
        error={sessionsQuery.error}
        onRetry={() => sessionsQuery.refetch()}
      >
        {sessions.length === 0 ? (
          <Feedback
            empty={{
              title: 'Chưa có buổi học nào cho lớp này',
              description: 'Chọn ngày trong khoảng thời gian học của lớp ở phía trên rồi nhấn Tạo buổi để bắt đầu điểm danh.',
            }}
          />
        ) : (
          <AttendanceEditor
            session={sessionData}
            rows={rows}
            draft={draft}
            loading={attendanceQuery.isLoading}
            fetching={attendanceQuery.isFetching && !attendanceQuery.isLoading}
            error={attendanceQuery.error}
            onRetry={() => attendanceQuery.refetch()}
            saving={saveAttendanceMutation.isPending}
            staleConflict={Boolean(staleConflict)}
            onChangeStatus={handleChangeStatus}
            onMarkUnmarkedPresent={handleMarkUnmarkedPresent}
            onSave={handleSave}
            onDiscard={handleDiscard}
          />
        )}
      </Feedback>

      <Dialog.Root
        open={Boolean(pendingAction)}
        onOpenChange={open => {
          if (!open) setPendingAction(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
          <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
            <div className='flex items-start justify-between gap-3'>
              <Dialog.Title className='min-w-0 flex-1 text-lg font-semibold text-fg'>
                Thay đổi điểm danh chưa được lưu
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button variant='ghost' size='icon' icon={X} aria-label='Đóng hộp thoại cảnh báo thay đổi chưa lưu' />
              </Dialog.Close>
            </div>
            <Dialog.Description className='mt-2 text-sm text-fg-2 [overflow-wrap:anywhere]'>
              {pendingDescription}
            </Dialog.Description>
            <div className='mt-6 flex flex-wrap justify-end gap-2'>
              <Dialog.Close asChild>
                <Button type='button' variant='outline' size='md'>
                  Ở lại buổi hiện tại
                </Button>
              </Dialog.Close>
              <Button
                type='button'
                variant='danger'
                size='md'
                onClick={handleConfirmPendingAction}
              >
                Hủy thay đổi và chuyển
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}

export default function AttendancePanel({ classId }) {
  const { user } = useAuth();
  const role = user?.role;

  if (role === 'TEACHER') {
    return <TeacherAttendancePanel classId={classId} user={user} />;
  }

  if (role === 'STUDENT') {
    return <StudentAttendancePanel classId={classId} user={user} />;
  }

  return (
    <div
      role='alert'
      className='flex items-start gap-3 rounded-card border border-danger/50 bg-raised p-5 shadow-[var(--shadow-card)]'
    >
      <ShieldAlert className='mt-0.5 h-5 w-5 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
      <div className='space-y-1'>
        <p className='text-sm font-semibold text-fg'>Không có quyền truy cập mục điểm danh</p>
        <p className='text-sm text-fg-2'>Chỉ giảng viên phụ trách hoặc sinh viên đang học mới có thể xem mục này.</p>
      </div>
    </div>
  );
}
