import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { errMsg } from '../lib/api';
import {
  MAX_SLOTS,
  WEEKDAY_OPTIONS,
  useCreateClassMutation,
  validateClassInput,
} from '../lib/classes';
import { cn } from '../lib/cn';
import AcademicSelect from './AcademicSelect';
import Button from './ui/Button';
import { FormField, focusFirstInvalid } from './ui/Feedback';

function createEmptySlot(id) {
  return { id, weekday: '1', start: '', end: '' };
}

const INITIAL_FORM = {
  code: '',
  name: '',
  semester: '',
  academicYear: '',
  startsOn: '',
  endsOn: '',
  credits: '',
  capacity: '',
};

export default function ClassForm({ onSuccess, onCancel, className }) {
  const { user } = useAuth();
  const createMutation = useCreateClassMutation(user?.id);
  const formRef = useRef(null);
  const submittingRef = useRef(false);
  const nextSlotIdRef = useRef(2);

  const [values, setValues] = useState(INITIAL_FORM);
  const [slots, setSlots] = useState(() => [createEmptySlot(1)]);
  const [errors, setErrors] = useState({});
  const [slotErrors, setSlotErrors] = useState([{}]);
  const [apiError, setApiError] = useState('');
  const [focusTick, setFocusTick] = useState(0);

  const busy = createMutation.isPending;

  useEffect(() => {
    if (focusTick > 0 && !busy) {
      focusFirstInvalid(formRef.current);
    }
  }, [focusTick, busy]);

  function handleFieldChange(field, value) {
    setValues(prev => ({ ...prev, [field]: value }));
    setApiError('');
    if (errors[field]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (field === 'startsOn' || field === 'endsOn') {
      setSlotErrors(prev =>
        prev.map(item => {
          if (!item?.weekday) return item;
          const next = { ...item };
          delete next.weekday;
          return next;
        })
      );
    }
  }

  function handleSlotChange(index, field, value) {
    setSlots(prev => prev.map((slot, idx) => (idx === index ? { ...slot, [field]: value } : slot)));
    setApiError('');
    setSlotErrors(prev =>
      prev.map((item, idx) => {
        if (idx === index) {
          const next = { ...item };
          delete next[field];
          delete next.row;
          return next;
        }
        if (item?.row) {
          const next = { ...item };
          delete next.row;
          if (next.start?.startsWith('Trùng giờ')) delete next.start;
          return next;
        }
        return item;
      })
    );
  }

  function handleAddSlot() {
    if (slots.length >= MAX_SLOTS || busy) return;
    const id = nextSlotIdRef.current;
    nextSlotIdRef.current += 1;
    setSlots(prev => [...prev, createEmptySlot(id)]);
    setSlotErrors(prev => [...prev, {}]);
    if (errors.slots) {
      setErrors(prev => {
        const next = { ...prev };
        delete next.slots;
        return next;
      });
    }
  }

  function handleRemoveSlot(index) {
    if (slots.length <= 1 || busy) return;
    setSlots(prev => prev.filter((_, idx) => idx !== index));
    setSlotErrors(prev => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current || busy) return;

    setApiError('');
    const result = validateClassInput({ ...values, slots });
    setErrors(result.errors);
    setSlotErrors(result.slotErrors);

    if (!result.valid) {
      setFocusTick(prev => prev + 1);
      return;
    }

    submittingRef.current = true;
    try {
      const departmentId = new FormData(event.currentTarget).get('departmentId');
      if (departmentId) result.payload.departmentId = departmentId;
      const created = await createMutation.mutateAsync(result.payload);
      onSuccess?.(created);
    } catch (error) {
      const code = error?.response?.data?.code;
      const message = errMsg(error);
      if (code === 'CLASS_CODE_TAKEN') {
        setErrors({ code: message });
        setFocusTick(prev => prev + 1);
      } else {
        setApiError(message);
      }
    } finally {
      submittingRef.current = false;
    }
  }

  const inputClass = hasError =>
    cn(
      'min-h-11 w-full min-w-0 rounded-input border bg-canvas px-3 py-2 text-sm text-fg placeholder:text-fg-2 focus:border-brand disabled:opacity-70',
      hasError ? 'border-danger' : 'border-line-2'
    );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      aria-busy={busy}
      className={cn('space-y-5', className)}
    >
      <p className='rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-[13px] leading-[18px] text-fg-2'>
        Lớp học phần mới tạo sẽ ở trạng thái <span className='font-medium text-fg'>Đã đóng</span> đăng ký. Bạn có thể
        mở đăng ký sau khi kiểm tra lại thông tin lớp.
      </p>

      <fieldset disabled={busy} className='min-w-0 space-y-4'>
        <div className='grid min-w-0 gap-4 sm:grid-cols-2'>
          <FormField
            id='class-code'
            label='Mã lớp học phần'
            required
            hint='1–32 ký tự chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.'
            error={errors.code}
          >
            <input
              name='code'
              type='text'
              required
              maxLength={32}
              autoCapitalize='characters'
              spellCheck={false}
              placeholder='INT2204-01'
              value={values.code}
              onChange={event => handleFieldChange('code', event.target.value)}
              className={inputClass(Boolean(errors.code))}
            />
          </FormField>

          <FormField id='class-credits' label='Số tín chỉ' required error={errors.credits}>
            <input
              name='credits'
              type='number'
              required
              min={1}
              max={10000}
              step={1}
              inputMode='numeric'
              placeholder='3'
              value={values.credits}
              onChange={event => handleFieldChange('credits', event.target.value)}
              className={cn(inputClass(Boolean(errors.credits)), 'tabular-nums')}
            />
          </FormField>
          <FormField
            id='class-capacity'
            label='Sĩ số tối đa'
            required
            hint='Số nguyên từ 1 đến 10000.'
            error={errors.capacity}
          >
            <input
              name='capacity'
              type='number'
              required
              min={1}
              max={10000}
              step={1}
              inputMode='numeric'
              placeholder='40'
              value={values.capacity}
              onChange={event => handleFieldChange('capacity', event.target.value)}
              className={cn(inputClass(Boolean(errors.capacity)), 'tabular-nums')}
            />
          </FormField>
          <AcademicSelect role='COURSE' />
        </div>
        <FormField
          id='class-name'
          label='Tên học phần'
          required
          hint='Từ 1 đến 150 ký tự.'
          error={errors.name}
        >
          <input
            name='name'
            type='text'
            required
            maxLength={150}
            placeholder='Cấu trúc dữ liệu và giải thuật'
            value={values.name}
            onChange={event => handleFieldChange('name', event.target.value)}
            className={inputClass(Boolean(errors.name))}
          />
        </FormField>

        <div className='grid min-w-0 gap-4 sm:grid-cols-2'>
          <FormField
            id='class-semester'
            label='Học kỳ'
            required
            hint='Ví dụ: HK1, HK2, Hè (tối đa 30 ký tự).'
            error={errors.semester}
          >
            <input
              name='semester'
              type='text'
              required
              maxLength={30}
              placeholder='HK1'
              value={values.semester}
              onChange={event => handleFieldChange('semester', event.target.value)}
              className={inputClass(Boolean(errors.semester))}
            />
          </FormField>

          <FormField
            id='class-academic-year'
            label='Năm học'
            required
            hint='Hai năm liên tiếp, dạng YYYY-YYYY.'
            error={errors.academicYear}
          >
            <input
              name='academicYear'
              type='text'
              required
              maxLength={9}
              placeholder='2025-2026'
              value={values.academicYear}
              onChange={event => handleFieldChange('academicYear', event.target.value)}
              className={cn(inputClass(Boolean(errors.academicYear)), 'tabular-nums')}
            />
          </FormField>
        </div>

        <div className='grid min-w-0 gap-4 sm:grid-cols-2'>
          <FormField
            id='class-starts-on'
            label='Ngày bắt đầu'
            required
            error={errors.startsOn}
          >
            <input
              name='startsOn'
              type='date'
              required
              value={values.startsOn}
              onChange={event => handleFieldChange('startsOn', event.target.value)}
              className={cn(inputClass(Boolean(errors.startsOn)), 'tabular-nums')}
            />
          </FormField>

          <FormField
            id='class-ends-on'
            label='Ngày kết thúc'
            required
            error={errors.endsOn}
          >
            <input
              name='endsOn'
              type='date'
              required
              value={values.endsOn}
              onChange={event => handleFieldChange('endsOn', event.target.value)}
              className={cn(inputClass(Boolean(errors.endsOn)), 'tabular-nums')}
            />
          </FormField>
        </div>

        <div className='space-y-3 border-t border-line pt-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='min-w-0'>
              <h3 className='text-base font-semibold text-fg'>Lịch học theo tuần</h3>
              <p className='text-[13px] leading-[18px] text-fg-2'>
                Thêm từ 1 đến {MAX_SLOTS} ca học không trùng giờ. Dùng định dạng 24 giờ HH:mm (giờ kết thúc tối đa 24:00).
              </p>
            </div>
            <Button
              type='button'
              variant='outline'
              size='sm'
              icon={Plus}
              disabled={busy || slots.length >= MAX_SLOTS}
              onClick={handleAddSlot}
            >
              Thêm ca học
            </Button>
          </div>

          {errors.slots ? (
            <p role='alert' className='text-[13px] leading-[18px] font-medium text-danger'>
              {errors.slots}
            </p>
          ) : null}

          <div className='space-y-3'>
            {slots.map((slot, index) => {
              const rowErr = slotErrors[index] || {};
              return (
                <div
                  key={slot.id}
                  className='rounded-xl border border-line bg-canvas p-3.5'
                >
                  <div className='mb-3 flex items-center justify-between gap-2'>
                    <span className='text-sm font-semibold text-fg'>Ca {index + 1}</span>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      icon={Trash2}
                      disabled={busy || slots.length <= 1}
                      onClick={() => handleRemoveSlot(index)}
                      aria-label={`Xóa ca học ${index + 1}`}
                      className='text-fg-2 hover:text-danger'
                    />
                  </div>

                  <div className='grid min-w-0 gap-3 sm:grid-cols-3'>
                    <FormField
                      id={`slot-${slot.id}-weekday`}
                      label='Thứ'
                      required
                      error={rowErr.weekday}
                    >
                      <select
                        name={`slots[${index}].weekday`}
                        required
                        value={slot.weekday}
                        onChange={event => handleSlotChange(index, 'weekday', event.target.value)}
                        className={inputClass(Boolean(rowErr.weekday))}
                      >
                        {WEEKDAY_OPTIONS.map(option => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </FormField>

                    <FormField
                      id={`slot-${slot.id}-start`}
                      label='Giờ bắt đầu'
                      required
                      error={rowErr.start}
                    >
                      <input
                        name={`slots[${index}].start`}
                        type='text'
                        inputMode='numeric'
                        required
                        maxLength={5}
                        placeholder='07:00'
                        value={slot.start}
                        onChange={event => handleSlotChange(index, 'start', event.target.value)}
                        className={cn(inputClass(Boolean(rowErr.start)), 'tabular-nums')}
                      />
                    </FormField>

                    <FormField
                      id={`slot-${slot.id}-end`}
                      label='Giờ kết thúc'
                      required
                      error={rowErr.end}
                    >
                      <input
                        name={`slots[${index}].end`}
                        type='text'
                        inputMode='numeric'
                        required
                        maxLength={5}
                        placeholder='09:30'
                        value={slot.end}
                        onChange={event => handleSlotChange(index, 'end', event.target.value)}
                        className={cn(inputClass(Boolean(rowErr.end)), 'tabular-nums')}
                      />
                    </FormField>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </fieldset>

      {apiError ? (
        <p
          role='alert'
          className='flex items-start gap-2 rounded-xl border border-danger/40 bg-canvas px-3.5 py-2.5 text-sm font-medium text-danger'
        >
          <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
          <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{apiError}</span>
        </p>
      ) : null}

      <div aria-live='polite' className='empty:hidden'>
        {busy ? <p className='text-sm text-fg-2'>Đang tạo lớp học phần…</p> : null}
      </div>

      <div className='flex flex-wrap justify-end gap-2 border-t border-line pt-4'>
        {onCancel ? (
          <Button type='button' variant='outline' size='md' disabled={busy} onClick={onCancel}>
            Hủy
          </Button>
        ) : null}
        <Button type='submit' variant='brand' size='md' loading={busy} disabled={busy}>
          Tạo lớp học phần
        </Button>
      </div>
    </form>
  );
}
