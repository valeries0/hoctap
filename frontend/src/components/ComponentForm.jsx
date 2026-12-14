import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import api, { errMsg, get } from '../lib/api';
import { classQueryKey } from '../lib/classes';
import { cn } from '../lib/cn';
import Button from './ui/Button';
import { FormField, focusFirstInvalid } from './ui/Feedback';

const MAX_COMPONENTS = 50;
const MAX_NAME_LENGTH = 80;
const TOTAL_WEIGHT_SCALED = 10000;

const weightFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function foldName(value) {
  return String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('vi');
}

function formatPercentFromScaled(scaled) {
  return `${weightFormatter.format(scaled / 100)}%`;
}

function toScaledWeight(value) {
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

function formatWeightInputValue(value) {
  const scaled = toScaledWeight(value);
  if (scaled === null) return '';
  return String(scaled / 100).replace('.', ',');
}

export function parseWeightInput(raw) {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') {
    return {
      valid: false,
      value: null,
      scaled: null,
      empty: true,
      error: 'Vui lòng nhập trọng số.',
    };
  }
  if (!/^\d+(?:[.,]\d+)?$/.test(trimmed)) {
    return {
      valid: false,
      value: null,
      scaled: null,
      empty: false,
      error: 'Trọng số phải là số hợp lệ (dùng dấu phẩy hoặc dấu chấm, tối đa 2 chữ số thập phân).',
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
      empty: false,
      error: 'Trọng số chỉ được có tối đa 2 chữ số thập phân.',
    };
  }
  const scaled = Number(`${intPart}${fracTrimmed.padEnd(2, '0')}`);
  if (!Number.isSafeInteger(scaled) || scaled <= 0) {
    return {
      valid: false,
      value: null,
      scaled: null,
      empty: false,
      error: 'Trọng số phải lớn hơn 0%.',
    };
  }
  if (scaled > TOTAL_WEIGHT_SCALED) {
    return {
      valid: false,
      value: null,
      scaled: null,
      empty: false,
      error: 'Trọng số không được vượt quá 100%.',
    };
  }
  return {
    valid: true,
    value: scaled / 100,
    scaled,
    empty: false,
    error: null,
  };
}

function buildInitialItems(gradebook, nextKeyRef) {
  const source = Array.isArray(gradebook?.components) ? gradebook.components : [];
  if (source.length > 0) {
    return [...source]
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map(component => ({
        localKey: `existing-${component.id}`,
        id: component.id,
        name: component.name ?? '',
        weight: formatWeightInputValue(component.weight),
      }));
  }
  const key = `new-${nextKeyRef.current}`;
  nextKeyRef.current += 1;
  return [{ localKey: key, id: undefined, name: '', weight: '' }];
}

function buildScoredComponentMap(gradebook) {
  const counts = new Map();
  const rows = Array.isArray(gradebook?.rows) ? gradebook.rows : [];
  for (const row of rows) {
    const details = Array.isArray(row?.details) ? row.details : [];
    for (const detail of details) {
      if (detail.value !== null && detail.value !== undefined) {
        counts.set(detail.componentId, (counts.get(detail.componentId) || 0) + 1);
      }
    }
  }
  return counts;
}

export default function ComponentForm({
  classId,
  gradebook,
  onSuccess,
  onCancel,
  onReloadLatest,
  className,
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const formRef = useRef(null);
  const submittingRef = useRef(false);
  const nextKeyRef = useRef(1);
  const prevClassIdRef = useRef(classId);

  const [sourceGradebook, setSourceGradebook] = useState(gradebook || null);
  const [items, setItems] = useState(() => buildInitialItems(gradebook, nextKeyRef));
  const [dirty, setDirty] = useState(false);
  const [rowErrors, setRowErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [apiError, setApiError] = useState('');
  const [staleConflict, setStaleConflict] = useState('');
  const [reloading, setReloading] = useState(false);
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => {
    if (prevClassIdRef.current !== classId) {
      prevClassIdRef.current = classId;
      setDirty(false);
      setSourceGradebook(gradebook || null);
      setItems(buildInitialItems(gradebook, nextKeyRef));
      setRowErrors({});
      setFormError('');
      setApiError('');
      setStaleConflict('');
    }
  }, [classId, gradebook]);

  useEffect(() => {
    if (!gradebook) return;
    if (!dirty || sourceGradebook === null) {
      setSourceGradebook(gradebook);
      setItems(buildInitialItems(gradebook, nextKeyRef));
      setRowErrors({});
      setFormError('');
      setApiError('');
      setStaleConflict('');
    }
  }, [gradebook, dirty, sourceGradebook]);

  const saveMutation = useMutation({
    mutationFn: ({ version, components }) =>
      api.put(`/classes/${classId}/components`, { version, components }).then(res => res.data),
    onSuccess: updated => {
      if (user?.id) {
        queryClient.setQueryData([user.id, 'grades', classId], updated);
        return Promise.all([
          queryClient.invalidateQueries({ queryKey: [user.id, 'grades', classId] }),
          queryClient.invalidateQueries({ queryKey: classQueryKey(user.id, classId) }),
          queryClient.invalidateQueries({ queryKey: [user.id, 'classes'] }),
          queryClient.invalidateQueries({ queryKey: [user.id, 'stats', classId] }),
          queryClient.invalidateQueries({ queryKey: [user.id, 'dashboard'] }),
        ]);
      }
      return undefined;
    },
  });

  const busy = saveMutation.isPending || reloading;
  const baseVersion = sourceGradebook?.version ?? gradebook?.version ?? 0;

  useEffect(() => {
    if (focusTick > 0 && !busy) {
      focusFirstInvalid(formRef.current);
    }
  }, [focusTick, busy]);

  const scoredCountById = useMemo(
    () => buildScoredComponentMap(sourceGradebook),
    [sourceGradebook]
  );

  const weightSummary = useMemo(() => {
    let totalScaled = 0;
    let invalidCount = 0;
    for (const item of items) {
      const parsed = parseWeightInput(item.weight);
      if (parsed.valid) {
        totalScaled += parsed.scaled;
      } else {
        invalidCount += 1;
      }
    }
    const diffScaled = totalScaled - TOTAL_WEIGHT_SCALED;
    const isExact =
      diffScaled === 0 &&
      invalidCount === 0 &&
      items.length >= 1 &&
      items.length <= MAX_COMPONENTS;
    return {
      totalScaled,
      diffScaled,
      invalidCount,
      isExact,
    };
  }, [items]);

  function handleFieldChange(localKey, field, value) {
    setItems(prev =>
      prev.map(item => (item.localKey === localKey ? { ...item, [field]: value } : item))
    );
    setDirty(true);
    setFormError('');
    setApiError('');
    setRowErrors(prev => {
      const next = { ...prev };
      if (next[localKey]) {
        const updatedRow = { ...next[localKey] };
        delete updatedRow[field];
        if (Object.keys(updatedRow).length === 0) {
          delete next[localKey];
        } else {
          next[localKey] = updatedRow;
        }
      }
      if (field === 'name') {
        for (const [key, err] of Object.entries(next)) {
          if (err?.name && err.name.includes('trùng')) {
            const updatedRow = { ...err };
            delete updatedRow.name;
            if (Object.keys(updatedRow).length === 0) {
              delete next[key];
            } else {
              next[key] = updatedRow;
            }
          }
        }
      }
      return next;
    });
  }

  function handleBlurWeight(localKey) {
    setItems(prev =>
      prev.map(item => {
        if (item.localKey !== localKey) return item;
        const parsed = parseWeightInput(item.weight);
        if (!parsed.valid) return item;
        const normalized = formatWeightInputValue(parsed.value);
        if (normalized === item.weight) return item;
        return { ...item, weight: normalized };
      })
    );
  }

  function handleAddItem() {
    if (busy || items.length >= MAX_COMPONENTS) return;
    const localKey = `new-${nextKeyRef.current}`;
    nextKeyRef.current += 1;
    setItems(prev => [...prev, { localKey, id: undefined, name: '', weight: '' }]);
    setDirty(true);
    setFormError('');
    setApiError('');
  }

  function handleRemoveItem(localKey) {
    if (busy || items.length <= 1) return;
    const target = items.find(item => item.localKey === localKey);
    if (!target) return;
    if (target.id && scoredCountById.has(target.id)) return;
    setItems(prev => prev.filter(item => item.localKey !== localKey));
    setDirty(true);
    setFormError('');
    setApiError('');
    setRowErrors(prev => {
      if (!prev[localKey]) return prev;
      const next = { ...prev };
      delete next[localKey];
      return next;
    });
  }

  function handleMoveItem(index, direction) {
    if (busy) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    setItems(prev => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
    setDirty(true);
    setApiError('');
  }

  function handleResetToCurrent() {
    if (busy) return;
    setItems(buildInitialItems(sourceGradebook, nextKeyRef));
    setDirty(false);
    setRowErrors({});
    setFormError('');
    setApiError('');
  }

  async function handleReloadLatest() {
    if (reloading || saveMutation.isPending || !classId) return;
    setReloading(true);
    setApiError('');
    setFormError('');
    try {
      const fresh = onReloadLatest
        ? await onReloadLatest()
        : await get(`/classes/${classId}/grades`);
      if (fresh) {
        if (user?.id) {
          queryClient.setQueryData([user.id, 'grades', classId], fresh);
        }
        setSourceGradebook(fresh);
        setItems(buildInitialItems(fresh, nextKeyRef));
        setDirty(false);
        setRowErrors({});
        setStaleConflict('');
      }
    } catch (error) {
      setApiError(errMsg(error));
    } finally {
      setReloading(false);
    }
  }

  function validateAll(currentItems) {
    if (!Array.isArray(currentItems) || currentItems.length < 1 || currentItems.length > MAX_COMPONENTS) {
      return {
        valid: false,
        rowErrors: {},
        formError: `Cấu hình bảng điểm phải có từ 1 đến ${MAX_COMPONENTS} thành phần.`,
        payload: null,
      };
    }

    const nextRowErrors = {};
    const nameGroups = new Map();
    const parsedWeights = [];
    let totalScaled = 0;
    let hasWeightError = false;

    for (const item of currentItems) {
      const errors = {};
      const trimmedName = String(item.name ?? '').trim();
      if (trimmedName.length < 1) {
        errors.name = 'Nhập tên thành phần điểm.';
      } else if (trimmedName.length > MAX_NAME_LENGTH) {
        errors.name = `Tên thành phần điểm tối đa ${MAX_NAME_LENGTH} ký tự.`;
      } else {
        const folded = foldName(trimmedName);
        if (!nameGroups.has(folded)) {
          nameGroups.set(folded, []);
        }
        nameGroups.get(folded).push(item.localKey);
      }

      const parsedWeight = parseWeightInput(item.weight);
      parsedWeights.push(parsedWeight);
      if (!parsedWeight.valid) {
        errors.weight = parsedWeight.error;
        hasWeightError = true;
      } else {
        totalScaled += parsedWeight.scaled;
      }

      if (Object.keys(errors).length > 0) {
        nextRowErrors[item.localKey] = errors;
      }
    }

    for (const keys of nameGroups.values()) {
      if (keys.length > 1) {
        for (const key of keys) {
          nextRowErrors[key] = {
            ...(nextRowErrors[key] || {}),
            name: 'Tên các thành phần điểm không được trùng nhau.',
          };
        }
      }
    }

    let nextFormError = '';
    if (!hasWeightError && totalScaled !== TOTAL_WEIGHT_SCALED) {
      const diff = totalScaled - TOTAL_WEIGHT_SCALED;
      nextFormError =
        diff < 0
          ? `Tổng trọng số hiện là ${formatPercentFromScaled(totalScaled)}, còn thiếu ${formatPercentFromScaled(Math.abs(diff))} để đạt 100%.`
          : `Tổng trọng số hiện là ${formatPercentFromScaled(totalScaled)}, vượt quá ${formatPercentFromScaled(diff)} so với 100%.`;
    }

    const valid = Object.keys(nextRowErrors).length === 0 && !nextFormError;
    if (!valid) {
      return {
        valid: false,
        rowErrors: nextRowErrors,
        formError: nextFormError,
        payload: null,
      };
    }

    const payload = currentItems.map((item, index) => ({
      ...(item.id ? { id: item.id } : {}),
      name: item.name.trim(),
      weight: parsedWeights[index].value,
    }));

    return {
      valid: true,
      rowErrors: {},
      formError: '',
      payload,
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current || busy || staleConflict || !classId || !sourceGradebook) {
      return;
    }

    setApiError('');
    const result = validateAll(items);
    setRowErrors(result.rowErrors);
    setFormError(result.formError);

    if (!result.valid) {
      setFocusTick(prev => prev + 1);
      return;
    }

    submittingRef.current = true;
    try {
      const updated = await saveMutation.mutateAsync({
        version: baseVersion,
        components: result.payload,
      });
      setSourceGradebook(updated);
      setItems(buildInitialItems(updated, nextKeyRef));
      setDirty(false);
      setRowErrors({});
      setFormError('');
      setStaleConflict('');
      onSuccess?.(updated);
    } catch (error) {
      const code = error?.response?.data?.code;
      const message = errMsg(error);
      if (code === 'STALE_VERSION') {
        setStaleConflict(message);
      } else {
        setApiError(message);
      }
    } finally {
      submittingRef.current = false;
    }
  }

  const inputClass = hasError =>
    cn(
      'min-h-11 w-full min-w-0 rounded-[10px] border bg-raised px-3 py-2 text-sm text-fg placeholder:text-fg-2 focus:border-brand disabled:opacity-70',
      hasError ? 'border-danger' : 'border-line-2'
    );

  const totalStatusTone = weightSummary.isExact
    ? 'border-success/50 bg-canvas text-success'
    : weightSummary.diffScaled > 0
      ? 'border-danger/50 bg-canvas text-danger'
      : 'border-warning bg-canvas text-warning-fg';

  const deviationLabel = weightSummary.isExact
    ? 'Đủ 100% — Sẵn sàng lưu'
    : weightSummary.diffScaled < 0
      ? `Còn thiếu ${formatPercentFromScaled(Math.abs(weightSummary.diffScaled))}`
      : weightSummary.diffScaled > 0
        ? `Vượt quá ${formatPercentFromScaled(weightSummary.diffScaled)}`
        : 'Kiểm tra lại các ô trọng số chưa hợp lệ';

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      aria-busy={busy}
      className={cn('space-y-4', className)}
    >
      <div
        role='status'
        aria-live='polite'
        className={cn(
          'flex flex-col gap-2 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
          totalStatusTone
        )}
      >
        <div className='flex items-start gap-2.5'>
          {weightSummary.isExact ? (
            <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={2} aria-hidden='true' />
          ) : weightSummary.diffScaled > 0 ? (
            <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={2} aria-hidden='true' />
          ) : (
            <AlertTriangle className='mt-0.5 h-5 w-5 shrink-0 text-warning' strokeWidth={2} aria-hidden='true' />
          )}
          <div className='min-w-0 space-y-0.5'>
            <p className='text-sm font-semibold tabular-nums'>
              Tổng trọng số: {formatPercentFromScaled(weightSummary.totalScaled)}
            </p>
            <p className='text-[13px] leading-[18px] font-medium tabular-nums'>
              {deviationLabel}
            </p>
          </div>
        </div>
        <div className='flex flex-wrap items-center gap-2 text-xs font-medium text-fg-2 tabular-nums'>
          <span className='rounded-full border border-line bg-raised px-2.5 py-0.5'>
            {items.length}/{MAX_COMPONENTS} thành phần
          </span>
          <span className='rounded-full border border-line bg-raised px-2.5 py-0.5'>
            Phiên bản {baseVersion}
          </span>
        </div>
      </div>

      {staleConflict ? (
        <div
          role='alert'
          className='flex flex-col gap-3 rounded-xl border border-warning bg-canvas p-3.5 sm:flex-row sm:items-start sm:justify-between'
        >
          <div className='flex items-start gap-2.5'>
            <AlertTriangle className='mt-0.5 h-5 w-5 shrink-0 text-warning' strokeWidth={1.75} aria-hidden='true' />
            <div className='min-w-0 space-y-1'>
              <p className='text-sm font-semibold text-warning-fg'>Bảng điểm đã có phiên bản mới hơn</p>
              <p className='text-sm text-fg-2 [overflow-wrap:anywhere]'>{staleConflict}</p>
            </div>
          </div>
          <Button
            type='button'
            variant='brand'
            size='sm'
            icon={RefreshCw}
            loading={reloading}
            disabled={busy}
            onClick={handleReloadLatest}
          >
            Tải bản mới nhất
          </Button>
        </div>
      ) : null}

      <fieldset disabled={busy || Boolean(staleConflict)} className='min-w-0 space-y-3'>
        <legend className='sr-only'>Danh sách thành phần điểm</legend>
        {items.map((item, index) => {
          const err = rowErrors[item.localKey] || {};
          const scoredCount = item.id ? scoredCountById.get(item.id) || 0 : 0;
          const lockedByScores = scoredCount > 0;
          const removeDisabled = busy || Boolean(staleConflict) || items.length <= 1 || lockedByScores;
          const removeTitle = lockedByScores
            ? 'Không thể xóa thành phần đã có điểm của sinh viên.'
            : items.length <= 1
              ? 'Cần giữ lại ít nhất một thành phần điểm.'
              : undefined;

          return (
            <div
              key={item.localKey}
              className='rounded-xl border border-line bg-canvas p-3.5'
            >
              <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='text-sm font-semibold text-fg tabular-nums'>
                    Thành phần {index + 1}
                  </span>
                  {lockedByScores ? (
                    <span className='inline-flex items-center gap-1 rounded-full border border-line-2 bg-raised px-2 py-0.5 text-xs font-medium text-fg-2 tabular-nums'>
                      <Lock className='h-3 w-3 shrink-0' strokeWidth={2} aria-hidden='true' />
                      <span>Đã có điểm ({scoredCount} SV)</span>
                    </span>
                  ) : null}
                </div>
                <div className='flex items-center gap-1'>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-sm'
                    icon={ArrowUp}
                    disabled={busy || Boolean(staleConflict) || index === 0}
                    onClick={() => handleMoveItem(index, -1)}
                    aria-label={`Đưa thành phần ${index + 1} lên trên`}
                  />
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-sm'
                    icon={ArrowDown}
                    disabled={busy || Boolean(staleConflict) || index === items.length - 1}
                    onClick={() => handleMoveItem(index, 1)}
                    aria-label={`Đưa thành phần ${index + 1} xuống dưới`}
                  />
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-sm'
                    icon={Trash2}
                    disabled={removeDisabled}
                    title={removeTitle}
                    onClick={() => handleRemoveItem(item.localKey)}
                    aria-label={
                      lockedByScores
                        ? `Không thể xóa thành phần ${item.name || index + 1} vì đã có điểm`
                        : `Xóa thành phần ${item.name || index + 1}`
                    }
                    className='text-fg-2 hover:text-danger'
                  />
                </div>
              </div>

              <div className='grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]'>
                <FormField
                  id={`component-${item.localKey}-name`}
                  label='Tên thành phần'
                  required
                  error={err.name}
                >
                  <input
                    name={`components[${index}].name`}
                    type='text'
                    required
                    maxLength={MAX_NAME_LENGTH}
                    placeholder='Ví dụ: Chuyên cần, Giữa kỳ, Cuối kỳ'
                    value={item.name}
                    onChange={event => handleFieldChange(item.localKey, 'name', event.target.value)}
                    className={inputClass(Boolean(err.name))}
                  />
                </FormField>

                <FormField
                  id={`component-${item.localKey}-weight`}
                  label='Trọng số (%)'
                  required
                  error={err.weight}
                >
                  <input
                    name={`components[${index}].weight`}
                    type='text'
                    inputMode='decimal'
                    autoComplete='off'
                    spellCheck={false}
                    required
                    placeholder='30'
                    value={item.weight}
                    onChange={event => handleFieldChange(item.localKey, 'weight', event.target.value)}
                    onBlur={() => handleBlurWeight(item.localKey)}
                    className={cn(inputClass(Boolean(err.weight)), 'text-right tabular-nums')}
                  />
                </FormField>
              </div>

              {lockedByScores ? (
                <p className='mt-2 text-xs text-fg-2'>
                  Thành phần đã có điểm nên không thể xóa; bạn vẫn có thể sửa tên, trọng số hoặc thứ tự mà không mất điểm đã nhập.
                </p>
              ) : null}
            </div>
          );
        })}
      </fieldset>

      <div className='flex flex-wrap items-center justify-between gap-2'>
        <Button
          type='button'
          variant='outline'
          size='sm'
          icon={Plus}
          disabled={busy || Boolean(staleConflict) || items.length >= MAX_COMPONENTS}
          onClick={handleAddItem}
        >
          Thêm thành phần
        </Button>
        {dirty ? (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            icon={RotateCcw}
            disabled={busy}
            onClick={handleResetToCurrent}
          >
            Khôi phục ban đầu
          </Button>
        ) : null}
      </div>

      {formError ? (
        <p
          role='alert'
          className='flex items-start gap-2 rounded-xl border border-danger/40 bg-canvas px-3.5 py-2.5 text-sm font-medium text-danger'
        >
          <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
          <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{formError}</span>
        </p>
      ) : null}

      {apiError ? (
        <div
          role='alert'
          className='flex flex-col gap-2 rounded-xl border border-danger/40 bg-canvas px-3.5 py-2.5 text-sm font-medium text-danger sm:flex-row sm:items-center sm:justify-between'
        >
          <div className='flex items-start gap-2'>
            <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
            <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{apiError}</span>
          </div>
          {dirty ? (
            <Button
              type='button'
              variant='outline'
              size='xs'
              icon={RotateCcw}
              disabled={busy}
              onClick={handleResetToCurrent}
            >
              Khôi phục
            </Button>
          ) : null}
        </div>
      ) : null}

      <div aria-live='polite' className='empty:hidden'>
        {saveMutation.isPending ? (
          <p className='text-sm text-fg-2'>Đang lưu cấu hình trọng số…</p>
        ) : null}
      </div>

      <div className='flex flex-wrap justify-end gap-2 border-t border-line pt-4'>
        {onCancel ? (
          <Button type='button' variant='outline' size='md' disabled={busy} onClick={onCancel}>
            Hủy
          </Button>
        ) : null}
        <Button
          type='submit'
          variant='brand'
          size='md'
          loading={saveMutation.isPending}
          disabled={busy || Boolean(staleConflict) || !weightSummary.isExact || !sourceGradebook}
          title={!weightSummary.isExact ? 'Tổng trọng số phải đúng bằng 100% mới có thể lưu.' : undefined}
        >
          Lưu cấu hình
        </Button>
      </div>
    </form>
  );
}
