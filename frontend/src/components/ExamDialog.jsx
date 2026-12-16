import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import Modal from './ui/Modal';
import Button from './ui/Button';
import api, { errMsg } from '../lib/api';
import { fold } from '../lib/search';

const METHODS = ['Vấn đáp', 'Tiểu luận', 'Tự luận', 'Thực hành'];

const nextDay = (iso) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

const randRoom = () => {
  const n = String(Math.floor(Math.random() * 900) + 100);
  const a = Math.floor(Math.random() * 3) + 1;
  return `${n}-A${a}`;
};

const fmt = (iso) => {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('vi-VN');
};

export default function ExamDialog({ courses, initialId, close, onCreated }) {
  const fixed = !!initialId;
  const [keyword, setKeyword] = useState('');
  const [classId, setClassId] = useState(initialId ? String(initialId) : '');
  const [time, setTime] = useState('08:00');
  const [method, setMethod] = useState(METHODS[0]);
  const [room, setRoom] = useState(randRoom);
  const [date, setDate] = useState('');
  const [errors, setErrors] = useState({});

  const list = useMemo(() => {
    const f = fold(keyword.trim());
    return courses.filter((c) => !f || fold(`${c.code} ${c.name}`).includes(f));
  }, [courses, keyword]);

  const selected = courses.find((c) => String(c.id) === classId) || null;
  const minDate = selected ? nextDay(selected.endsOn) : undefined;

  const mutation = useMutation({
    mutationFn: (body) => api.post('/exams', body),
    onSuccess: (res) => onCreated(res.data),
  });

  const submit = (e) => {
    e.preventDefault();
    const next = {};
    if (!classId) next.classId = 'Vui lòng chọn lớp học phần.';
    if (!date) next.date = 'Vui lòng chọn ngày thi.';
    else if (minDate && date < minDate) next.date = `Ngày thi phải sau ${fmt(selected.endsOn)}.`;
    if (!time) next.time = 'Vui lòng chọn giờ thi.';
    if (!/^\d{3}-A[1-3]$/i.test(room.trim())) next.room = 'Nhập phòng theo mẫu 123-A1, 123-A2 hoặc 123-A3.';
    setErrors(next);
    if (Object.keys(next).length) return;
    mutation.mutate({
      classId,
      date,
      time,
      method,
      room: room.trim(),
    });
  };

  return (
    <Modal
      title='Tạo lịch thi'
      description='Chọn lớp học phần và sắp xếp ca thi phù hợp.'
      close={close}
      busy={mutation.isPending}
    >
      <form onSubmit={submit} className='mt-4 space-y-4 text-fg'>
        {!fixed && (
          <div>
            <label htmlFor='exam-classId' className='mb-1 block text-sm font-medium text-fg'>Lớp học phần</label>
            <input
              type='text'
              value={keyword}
              aria-label='Tìm lớp học phần'
              onChange={(e) => { setKeyword(e.target.value); setClassId(''); setDate(''); }}
              placeholder='Tìm theo mã hoặc tên...'
              className='mb-2 w-full rounded-input border border-line bg-canvas px-3 py-2 text-sm text-fg placeholder:text-fg-2 focus:border-brand focus:outline-none'
            />
            <select
              id='exam-classId' value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setDate('');
              }}
              className='min-w-0 w-full rounded-input border border-line bg-raised px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none'
            >
              <option value=''>-- Chọn lớp --</option>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name} ({c.semester} {c.academicYear})
                </option>
              ))}
            </select>
            {errors.classId && <p className='mt-1 text-xs text-danger'>{errors.classId}</p>}
          </div>
        )}

        {selected && (
          <div className='rounded-input border border-line bg-canvas px-3 py-2 text-sm text-fg-2'>
            <span className='font-medium text-fg'>{selected.code} · {selected.name}</span> · {selected.studentCount} sinh viên · Kết thúc {fmt(selected.endsOn)}
          </div>
        )}

        <div className='grid gap-3 sm:grid-cols-2'>
          <div>
            <label htmlFor='exam-date' className='mb-1 block text-sm font-medium text-fg'>Ngày thi</label>
            <input
              type='date'
              id='exam-date' value={date}
              min={minDate}
              onChange={(e) => setDate(e.target.value)}
              className='min-w-0 w-full rounded-input border border-line bg-raised px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none'
            />
            {errors.date && <p className='mt-1 text-xs text-danger'>{errors.date}</p>}
          </div>
          <div>
            <label htmlFor='exam-time' className='mb-1 block text-sm font-medium text-fg'>Giờ thi</label>
            <input
              type='time'
              id='exam-time' value={time}
              onChange={(e) => setTime(e.target.value)}
              className='min-w-0 w-full rounded-input border border-line bg-raised px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none'
            />
            {errors.time && <p className='mt-1 text-xs text-danger'>{errors.time}</p>}
          </div>
        </div>

        <div>
          <label htmlFor='exam-method' className='mb-1 block text-sm font-medium text-fg'>Hình thức</label>
          <select
            id='exam-method' value={method}
            onChange={(e) => setMethod(e.target.value)}
            className='min-w-0 w-full rounded-input border border-line bg-raised px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none'
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor='exam-room' className='mb-1 block text-sm font-medium text-fg'>Phòng thi</label>
          <div className='flex gap-2'>
            <input
              type='text'
              id='exam-room' value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder='xxx-A1'
              className='min-w-0 w-full rounded-input border border-line bg-raised px-3 py-2 text-sm text-fg placeholder:text-fg-2 focus:border-brand focus:outline-none'
            />
            <Button type='button' onClick={() => setRoom(randRoom())}>Đổi</Button>
          </div>
          {errors.room && <p className='mt-1 text-xs text-danger'>{errors.room}</p>}
        </div>

        {mutation.isError && (
          <p className='rounded-input bg-canvas px-3 py-2 text-sm text-danger'>{errMsg(mutation.error)}</p>
        )}

        <div className='flex justify-end gap-2 pt-2'>
          <Button type='button' onClick={close} disabled={mutation.isPending}>Hủy</Button>
          <Button variant='brand' type='submit' disabled={mutation.isPending}>
            {mutation.isPending ? 'Đang tạo...' : 'Tạo lịch thi'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
