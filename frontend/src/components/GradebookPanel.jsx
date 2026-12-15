import ReleaseSchedule from './ReleaseSchedule';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import api, { errMsg, get } from '../lib/api';
import { classQueryKey, fetchClass } from '../lib/classes';
import ComponentForm from './ComponentForm';
import ScoreEditor, {
  formatScoreInputValue,
  formatWeight,
  makeCellKey,
  parseScoreInput,
  toScaledScore,
} from './ScoreEditor';
import Button from './ui/Button';

const vietnamDateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function gradebookQueryKey(userId, classId) {
  return [userId, 'grades', classId];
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

function buildSavedScoreMap(rows) {
  const map = new Map();
  for (const row of rows) {
    const details = Array.isArray(row?.details) ? row.details : [];
    for (const detail of details) {
      map.set(makeCellKey(row.enrollmentId, detail.componentId), detail.value ?? null);
    }
  }
  return map;
}

function reconcileDraftWithGradebook(prevDraft, freshRows, freshComponents) {
  const validEnrollments = new Set(freshRows.map(row => row.enrollmentId));
  const validComponents = new Set(freshComponents.map(comp => comp.id));
  const freshScoreMap = buildSavedScoreMap(freshRows);
  const next = {};

  for (const [key, rawValue] of Object.entries(prevDraft)) {
    const [enrollmentId, componentId] = key.split(':');
    if (!validEnrollments.has(enrollmentId) || !validComponents.has(componentId)) continue;
    const parsed = parseScoreInput(rawValue);
    const freshValue = freshScoreMap.has(key) ? freshScoreMap.get(key) : null;
    const freshScaled = freshValue === null || freshValue === undefined ? null : toScaledScore(freshValue);
    if (!parsed.valid || parsed.scaled !== freshScaled) {
      next[key] = rawValue;
    }
  }
  return next;
}

function parseFilenameFromHeader(disposition, fallbackName) {
  if (typeof disposition === 'string' && disposition) {
    const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(disposition);
    if (utf8Match && utf8Match[1]) {
      try {
        return decodeURIComponent(utf8Match[1].trim());
      } catch {
        return utf8Match[1].trim();
      }
    }
    const basicMatch = /filename="?([^";\n]+)"?/i.exec(disposition);
    if (basicMatch && basicMatch[1]) {
      return basicMatch[1].trim();
    }
  }
  return fallbackName;
}

async function extractBlobErrorMessage(error) {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
        return parsed.message;
      }
    } catch {
      // Không phải JSON hợp lệ, dùng thông điệp dự phòng.
    }
  }
  return errMsg(error);
}

function PublicationBadge({ state }) {
  if (state === 'PUBLISHED') {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-raised px-3 py-1 text-xs font-semibold text-success'>
        <CheckCircle2 className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
        <span>Đã công bố</span>
      </span>
    );
  }
  if (state === 'CHANGED') {
    return (
      <span className='inline-flex items-center gap-1.5 rounded-full border border-warning bg-raised px-3 py-1 text-xs font-semibold text-warning-fg'>
        <AlertTriangle className='h-3.5 w-3.5 shrink-0 text-warning' strokeWidth={2} aria-hidden='true' />
        <span>Bản nháp mới chưa công bố</span>
      </span>
    );
  }
  return (
    <span className='inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-canvas px-3 py-1 text-xs font-semibold text-fg-2'>
      <Clock className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
      <span>Chưa công bố</span>
    </span>
  );
}

export default function GradebookPanel({ classId, configTrigger = null }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isTeacher = user?.role === 'TEACHER';

  const [draft, setDraft] = useState({});
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [staleConflict, setStaleConflict] = useState(null);
  const [reloadingConflict, setReloadingConflict] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);

  const saveLockRef = useRef(false);
  const publishLockRef = useRef(false);
  const exportLockRef = useRef(false);

  useEffect(() => {
    setDraft({});
    setNotice(null);
    setActionError(null);
    setStaleConflict(null);
    setConfigOpen(false);
  }, [classId, user?.id]);

  const classQuery = useQuery({
    queryKey: classQueryKey(user?.id, classId),
    queryFn: () => fetchClass(classId),
    enabled: Boolean(user?.id && classId && isTeacher),
  });

  const gradesQuery = useQuery({
    queryKey: gradebookQueryKey(user?.id, classId),
    queryFn: () => get(`/classes/${classId}/grades`),
    enabled: Boolean(user?.id && classId && isTeacher),
    refetchOnMount: 'always',
  });

  const gradebook = gradesQuery.data || null;
  const components = useMemo(
    () => (Array.isArray(gradebook?.components) ? gradebook.components : []),
    [gradebook]
  );
  const rows = useMemo(
    () => (Array.isArray(gradebook?.rows) ? gradebook.rows : []),
    [gradebook]
  );
  const savedScoreMap = useMemo(() => buildSavedScoreMap(rows), [rows]);

  const totalWeight = useMemo(() => {
    let sumScaled = 0;
    for (const comp of components) {
      const scaled = toScaledScore(comp.weight);
      if (scaled !== null) sumScaled += scaled;
    }
    return sumScaled / 100;
  }, [components]);

  const { dirtyEntries, invalidCells } = useMemo(() => {
    const entries = [];
    const invalid = new Map();
    const validEnrollments = new Set(rows.map(row => row.enrollmentId));
    const validComponents = new Set(components.map(comp => comp.id));

    for (const [key, rawValue] of Object.entries(draft)) {
      const [enrollmentId, componentId] = key.split(':');
      if (!validEnrollments.has(enrollmentId) || !validComponents.has(componentId)) continue;
      const parsed = parseScoreInput(rawValue);
      if (!parsed.valid) {
        invalid.set(key, parsed.error);
        continue;
      }
      const saved = savedScoreMap.has(key) ? savedScoreMap.get(key) : null;
      const savedScaled = saved === null || saved === undefined ? null : toScaledScore(saved);
      if (parsed.scaled !== savedScaled) {
        entries.push({ enrollmentId, componentId, value: parsed.value });
      }
    }
    return { dirtyEntries: entries, invalidCells: invalid };
  }, [draft, rows, components, savedScoreMap]);

  const hasUnsavedChanges = dirtyEntries.length > 0 || invalidCells.size > 0;
  const publicationState = gradebook?.publicationState || 'UNPUBLISHED';

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    function handleBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  function invalidateAfterScoreSave() {
    if (!user?.id) return Promise.resolve();
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: gradebookQueryKey(user.id, classId) }),
      queryClient.invalidateQueries({ queryKey: classQueryKey(user.id, classId) }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'classes'] }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'stats', classId] }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'dashboard'] }),
    ]);
  }

  function invalidateAfterPublish() {
    if (!user?.id) return Promise.resolve();
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: gradebookQueryKey(user.id, classId) }),
      queryClient.invalidateQueries({ queryKey: classQueryKey(user.id, classId) }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'classes'] }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'results', classId] }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'stats', classId] }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'notifications'] }),
      queryClient.invalidateQueries({ queryKey: [user.id, 'dashboard'] }),
    ]);
  }

  const saveScoresMutation = useMutation({
    mutationFn: ({ version, entries }) =>
      api.put(`/classes/${classId}/scores`, { version, entries }).then(res => res.data),
    onSuccess: updated => {
      if (user?.id) {
        queryClient.setQueryData(gradebookQueryKey(user.id, classId), updated);
      }
      return invalidateAfterScoreSave();
    },
  });

  const publishMutation = useMutation({
    mutationFn: ({ version }) =>
      api.post(`/classes/${classId}/publications`, { version }).then(res => res.data),
    onSuccess: published => {
      if (user?.id) {
        queryClient.setQueryData(gradebookQueryKey(user.id, classId), prev => {
          if (!prev) return prev;
          return {
            ...prev,
            publicationState: 'PUBLISHED',
            publishedAt: published?.publishedAt ?? prev.publishedAt,
          };
        });
      }
      return invalidateAfterPublish();
    },
  });

  function handleChangeCell(enrollmentId, componentId, rawValue) {
    if (staleConflict || saveScoresMutation.isPending) return;
    const key = makeCellKey(enrollmentId, componentId);
    const saved = savedScoreMap.has(key) ? savedScoreMap.get(key) : null;
    const savedFormatted = formatScoreInputValue(saved);
    setActionError(null);
    setNotice(null);
    setDraft(prev => {
      if (rawValue === savedFormatted) {
        if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: rawValue };
    });
  }

  function handleBlurCell(enrollmentId, componentId) {
    const key = makeCellKey(enrollmentId, componentId);
    setDraft(prev => {
      if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev;
      const parsed = parseScoreInput(prev[key]);
      if (!parsed.valid) return prev;
      const saved = savedScoreMap.has(key) ? savedScoreMap.get(key) : null;
      const savedScaled = saved === null || saved === undefined ? null : toScaledScore(saved);
      if (parsed.scaled === savedScaled) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      const normalized = formatScoreInputValue(parsed.value);
      if (normalized === prev[key]) return prev;
      return { ...prev, [key]: normalized };
    });
  }

  function handleResetCell(enrollmentId, componentId) {
    const key = makeCellKey(enrollmentId, componentId);
    setDraft(prev => {
      if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setActionError(null);
  }

  function handleDiscard() {
    if (!hasUnsavedChanges || saveScoresMutation.isPending) return;
    setDraft({});
    setActionError(null);
    setNotice('Đã hủy các thay đổi điểm chưa lưu.');
  }

  async function handleSave() {
    if (
      !gradebook ||
      staleConflict ||
      invalidCells.size > 0 ||
      dirtyEntries.length === 0 ||
      saveLockRef.current ||
      saveScoresMutation.isPending
    ) {
      return;
    }
    saveLockRef.current = true;
    setActionError(null);
    setNotice(null);
    try {
      const updated = await saveScoresMutation.mutateAsync({
        version: gradebook.version,
        entries: dirtyEntries,
      });
      setDraft({});
      setStaleConflict(null);
      if (updated?.publicationState === 'CHANGED') {
        setNotice(
          `Đã lưu ${dirtyEntries.length} ô điểm vào bản nháp (phiên bản ${updated.version}). Bạn có thể công bố lại ngay hoặc hẹn giờ.`
        );
      } else {
        setNotice(`Đã lưu ${dirtyEntries.length} ô điểm (phiên bản ${updated?.version ?? gradebook.version}).`);
      }
    } catch (error) {
      const code = error?.response?.data?.code;
      const message = errMsg(error);
      if (code === 'STALE_VERSION') {
        setStaleConflict(message);
      } else {
        setActionError(message);
        if (code === 'INVALID_ENROLLMENT' || code === 'INVALID_COMPONENT') {
          void gradesQuery.refetch();
        }
      }
    } finally {
      saveLockRef.current = false;
    }
  }

  const publishBlockedReason = useMemo(() => {
    if (!gradebook) return 'Chưa tải xong dữ liệu bảng điểm.';
    if (staleConflict) return 'Cần tải phiên bản bảng điểm mới nhất trước khi công bố.';
    if (hasUnsavedChanges) return 'Cần lưu hoặc hủy các thay đổi chưa lưu trước khi công bố.';
    if (components.length === 0) return 'Chưa có cấu hình thành phần điểm để công bố.';
    if (rows.length === 0) return 'Lớp học phần chưa có sinh viên đang học để công bố.';
    if (publicationState === 'PUBLISHED') return 'Bảng điểm hiện hành đã được công bố cho sinh viên.';
    return null;
  }, [gradebook, staleConflict, hasUnsavedChanges, components.length, rows.length, publicationState]);

  async function handlePublish() {
    if (
      publishBlockedReason ||
      !gradebook ||
      saveScoresMutation.isPending ||
      publishMutation.isPending ||
      publishLockRef.current
    ) {
      return;
    }
    const wasRepublish = publicationState === 'CHANGED';
    publishLockRef.current = true;
    setActionError(null);
    setNotice(null);
    try {
      const result = await publishMutation.mutateAsync({ version: gradebook.version });
      setStaleConflict(null);
      const recipientCount = Number(result?.recipientCount) || rows.length;
      setNotice(
        wasRepublish
          ? `Đã công bố lại bảng điểm (phiên bản ${result.version}) cho ${recipientCount} sinh viên.`
          : `Đã công bố bảng điểm (phiên bản ${result.version}) cho ${recipientCount} sinh viên.`
      );
    } catch (error) {
      const code = error?.response?.data?.code;
      const message = errMsg(error);
      if (code === 'STALE_VERSION') {
        setStaleConflict(message);
      } else {
        setActionError(message);
        if (code === 'NO_COMPONENTS' || code === 'EMPTY_CLASS') {
          void gradesQuery.refetch();
        }
      }
    } finally {
      publishLockRef.current = false;
    }
  }

  async function handleReloadLatest(discardLocalDraft) {
    if (reloadingConflict) return;
    setReloadingConflict(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await gradesQuery.refetch();
      const freshRows = Array.isArray(result.data?.rows) ? result.data.rows : [];
      const freshComponents = Array.isArray(result.data?.components) ? result.data.components : [];
      setStaleConflict(null);
      if (discardLocalDraft) {
        setDraft({});
        setNotice('Đã tải phiên bản bảng điểm mới nhất và hủy các thay đổi nháp cục bộ.');
      } else {
        setDraft(prev => reconcileDraftWithGradebook(prev, freshRows, freshComponents));
        setNotice('Đã tải phiên bản bảng điểm mới nhất. Kiểm tra lại rồi nhấn Lưu bảng điểm để áp dụng.');
      }
    } catch (error) {
      setActionError(errMsg(error));
    } finally {
      setReloadingConflict(false);
    }
  }

  function handleComponentsSaved(updated) {
    setConfigOpen(false);
    setActionError(null);
    setStaleConflict(null);
    const freshRows = Array.isArray(updated?.rows) ? updated.rows : [];
    const freshComponents = Array.isArray(updated?.components) ? updated.components : [];
    setDraft(prev => reconcileDraftWithGradebook(prev, freshRows, freshComponents));
    if (updated?.publicationState === 'CHANGED') {
      setNotice(
        `Đã cập nhật cấu hình trọng số (phiên bản ${updated.version}). Bạn có thể công bố lại ngay hoặc hẹn giờ.`
      );
    } else {
      setNotice(
        `Đã lưu cấu hình trọng số (phiên bản ${updated?.version ?? gradebook?.version ?? 0}).`
      );
    }
  }

  async function handleReloadForConfig() {
    const result = await gradesQuery.refetch();
    if (result.error) throw result.error;
    const freshRows = Array.isArray(result.data?.rows) ? result.data.rows : [];
    const freshComponents = Array.isArray(result.data?.components) ? result.data.components : [];
    setStaleConflict(null);
    setDraft(prev => reconcileDraftWithGradebook(prev, freshRows, freshComponents));
    return result.data;
  }

  async function handleExportExcel() {
    if (exportLockRef.current || exporting || !classId) return;
    exportLockRef.current = true;
    setExporting(true);
    setActionError(null);
    setNotice(null);
    try {
      const response = await api.get(`/classes/${classId}/grades.xlsx`, {
        responseType: 'blob',
      });
      const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
      if (contentType.includes('application/json') && response.data instanceof Blob) {
        const text = await response.data.text();
        let message = 'Không thể xuất tệp Excel bảng điểm.';
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
            message = parsed.message;
          }
        } catch {
          // Giữ thông điệp mặc định.
        }
        setActionError(message);
        return;
      }
      const fallbackCode = (classQuery.data?.code || classId).replace(/[^A-Za-z0-9._-]/g, '_');
      const filename = parseFilenameFromHeader(
        response.headers?.['content-disposition'],
        `bang-diem-${fallbackCode}.xlsx`
      );
      const blob = response.data instanceof Blob
        ? response.data
        : new Blob([response.data], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setNotice(`Đã tải xuống tệp bảng điểm ${filename}.`);
    } catch (error) {
      const message = await extractBlobErrorMessage(error);
      setActionError(message);
    } finally {
      exportLockRef.current = false;
      setExporting(false);
    }
  }

  if (!isTeacher) {
    return (
      <div
        role='alert'
        className='flex items-start gap-3 rounded-card border border-line bg-raised p-6 shadow-[var(--shadow-card)]'
      >
        <ShieldAlert className='mt-0.5 h-5 w-5 shrink-0 text-danger' strokeWidth={1.75} aria-hidden='true' />
        <p className='text-sm text-fg-2'>Chỉ giảng viên phụ trách lớp học phần mới có thể quản lý bảng điểm.</p>
      </div>
    );
  }

  const publishButtonLabel =
    publicationState === 'CHANGED'
      ? 'Công bố lại'
      : publicationState === 'PUBLISHED'
        ? 'Đã công bố'
        : 'Công bố bảng điểm';

  return (
    <section aria-label='Bảng điểm giảng viên' className='space-y-4'>
      <div className='rounded-card border border-line bg-raised p-4 shadow-[var(--shadow-card)] sm:p-5'>
        <div className='flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between'>
          <div className='min-w-0 space-y-2'>
            <div className='flex flex-wrap items-center gap-2'>
              <FileSpreadsheet className='h-5 w-5 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
              <h2 className='text-base font-semibold text-fg'>Bảng điểm học phần</h2>
              {gradebook ? <PublicationBadge state={publicationState} /> : null}
              {gradebook ? (
                <span className='inline-flex items-center rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs font-medium text-fg-2 tabular-nums'>
                  Phiên bản {gradebook.version}
                </span>
              ) : null}
            </div>

            <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] leading-[18px] text-fg-2'>
              {gradebook?.publishedAt ? (
                <span className='tabular-nums'>
                  Công bố gần nhất: {formatPublishedAt(gradebook.publishedAt)}
                </span>
              ) : (
                <span>Sinh viên chỉ xem được điểm sau khi giảng viên công bố.</span>
              )}
              {components.length > 0 ? (
                <span className='tabular-nums'>
                  Tổng trọng số: <strong className='font-semibold text-fg'>{formatWeight(totalWeight)}</strong>
                </span>
              ) : null}
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            {configTrigger ?? (
              <Button
                type='button'
                variant={components.length === 0 ? 'brand' : 'outline'}
                size='md'
                icon={SlidersHorizontal}
                disabled={
                  gradesQuery.isLoading ||
                  !gradebook ||
                  saveScoresMutation.isPending ||
                  publishMutation.isPending
                }
                onClick={() => setConfigOpen(true)}
              >
                Cấu hình trọng số
              </Button>
            )}
            <Button
              type='button'
              variant='outline'
              size='md'
              icon={Download}
              loading={exporting}
              disabled={exporting || gradesQuery.isLoading || !gradebook}
              onClick={handleExportExcel}
            >
              Xuất Excel
            </Button>
            <Button
              type='button'
              variant='brand'
              size='md'
              icon={Send}
              loading={publishMutation.isPending}
              disabled={
                Boolean(publishBlockedReason) ||
                publishMutation.isPending ||
                saveScoresMutation.isPending ||
                gradesQuery.isLoading
              }
              title={publishBlockedReason || undefined}
              onClick={handlePublish}
            >
              {publishButtonLabel}
            </Button>
          </div>
        </div>

        {gradebook && publicationState !== 'PUBLISHED' && (
          <ReleaseSchedule classId={classId} gradebook={gradebook} blockedReason={publishBlockedReason} refresh={invalidateAfterPublish} />
        )}

        {gradebook && publicationState === 'CHANGED' && !hasUnsavedChanges && !staleConflict ? (
          <div
            role='status'
            className='mt-4 flex items-start gap-2.5 rounded-xl border border-warning bg-canvas px-4 py-3 text-sm text-fg'
          >
            <AlertTriangle
              className='mt-0.5 h-5 w-5 shrink-0 text-warning'
              strokeWidth={1.75}
              aria-hidden='true'
            />
            <p className='min-w-0 flex-1 text-fg-2'>
              <strong className='font-semibold text-warning-fg'>Nháp chờ công bố lại:</strong> Bảng điểm hiện hành
              đã có thay đổi so với bản công bố trước. Sinh viên vẫn xem bản cũ đến khi phiên bản mới được công bố.
            </p>
          </div>
        ) : null}

        {gradebook && hasUnsavedChanges && !staleConflict ? (
          <div
            role='status'
            className='mt-4 flex items-start gap-2.5 rounded-xl border border-brand/40 bg-canvas px-4 py-3 text-sm text-fg'
          >
            <AlertCircle
              className='mt-0.5 h-5 w-5 shrink-0 text-brand'
              strokeWidth={1.75}
              aria-hidden='true'
            />
            <p className='min-w-0 flex-1 text-fg-2'>
              Đang có thay đổi điểm chưa lưu. Nút công bố tạm khóa để tránh công bố thiếu dữ liệu — hãy lưu hoặc hủy
              thay đổi cục bộ trước khi công bố.
            </p>
          </div>
        ) : null}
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
                <p className='text-sm font-semibold text-warning-fg'>Bảng điểm đã có phiên bản mới hơn</p>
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

      <ScoreEditor
        components={components}
        rows={rows}
        draft={draft}
        dirtyEntries={dirtyEntries}
        invalidCells={invalidCells}
        savedScoreMap={savedScoreMap}
        loading={gradesQuery.isLoading}
        fetching={gradesQuery.isFetching && !gradesQuery.isLoading}
        error={gradesQuery.error}
        onRetry={() => gradesQuery.refetch()}
        saving={saveScoresMutation.isPending}
        staleConflict={Boolean(staleConflict)}
        onChangeCell={handleChangeCell}
        onBlurCell={handleBlurCell}
        onResetCell={handleResetCell}
        onSave={handleSave}
        onDiscard={handleDiscard}
      />

      {!configTrigger ? (
        <Dialog.Root open={configOpen} onOpenChange={setConfigOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
            <Dialog.Content className='fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-6 shadow-[var(--shadow-dialog)] focus:outline-none'>
              <div className='flex items-start justify-between gap-3'>
                <div className='min-w-0 flex-1'>
                  <Dialog.Title className='text-lg font-semibold text-fg'>
                    Cấu hình trọng số bảng điểm
                  </Dialog.Title>
                  <Dialog.Description className='mt-1 text-sm text-fg-2'>
                    Thêm, sửa, sắp xếp hoặc xóa thành phần chưa có điểm. Tổng trọng số phải đúng bằng 100%.
                  </Dialog.Description>
                </div>
                <Dialog.Close asChild>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    icon={X}
                    aria-label='Đóng hộp thoại cấu hình trọng số'
                  />
                </Dialog.Close>
              </div>

              {gradebook ? (
                <ComponentForm
                  classId={classId}
                  gradebook={gradebook}
                  onSuccess={handleComponentsSaved}
                  onCancel={() => setConfigOpen(false)}
                  onReloadLatest={handleReloadForConfig}
                  className='mt-5'
                />
              ) : null}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : null}
    </section>
  );
}
