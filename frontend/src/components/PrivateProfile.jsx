import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Contact, Home, IdCard, MapPin, Pencil, Save, UserRound } from 'lucide-react';
import api, { errMsg, sessionVersion } from '../lib/api';
import Button from './ui/Button';
import { Feedback, FormField } from './ui/Feedback';

const sections = [
  {
    title: 'Thông tin chung',
    icon: UserRound,
    fields: [
      { name: 'gender', label: 'Giới tính', options: ['Nam', 'Nữ', 'Khác'] },
      { name: 'birthDate', label: 'Ngày sinh', type: 'date' },
      { name: 'nationality', label: 'Quốc tịch' },
      { name: 'ethnicity', label: 'Dân tộc' },
      { name: 'religion', label: 'Tôn giáo' },
    ],
  },
  {
    title: 'Định danh',
    icon: IdCard,
    fields: [
      { name: 'identityNumber', label: 'Số định danh', sensitive: true, max: 12, pattern: '[0-9]{12}', hint: 'Gồm 12 chữ số.' },
      { name: 'identityIssuedOn', label: 'Ngày cấp', type: 'date' },
      { name: 'identityIssuedBy', label: 'Nơi cấp', max: 250 },
      { name: 'passportNumber', label: 'Số hộ chiếu', sensitive: true, max: 20, pattern: '[a-zA-Z0-9]{5,20}', hint: 'Gồm 5–20 chữ cái không dấu và chữ số.' },
    ],
  },
  {
    title: 'Nơi sinh',
    icon: MapPin,
    fields: [
      { name: 'birthType', label: 'Loại nơi sinh', options: ['Trong nước', 'Nước ngoài'] },
      { name: 'birthProvince', label: 'Tỉnh/thành phố nơi sinh' },
    ],
  },
  {
    title: 'Quê quán',
    icon: Contact,
    fields: [
      { name: 'hometownProvince', label: 'Tỉnh/thành phố' },
      { name: 'hometownDistrict', label: 'Quận/huyện' },
      { name: 'hometownWard', label: 'Xã/phường/đặc khu' },
    ],
  },
  {
    title: 'Địa chỉ thường trú',
    icon: Home,
    fields: [
      { name: 'postalCode', label: 'Mã bưu chính', max: 12 },
      { name: 'permanentProvince', label: 'Tỉnh/thành phố' },
      { name: 'permanentDistrict', label: 'Quận/huyện' },
      { name: 'permanentWard', label: 'Xã/phường/đặc khu' },
      { name: 'permanentAddress', label: 'Địa chỉ', max: 300 },
    ],
  },
  {
    title: 'Thông tin học vụ',
    icon: BookOpen,
    fields: [
      { name: 'studyStatus', label: 'Trạng thái học tập' },
      { name: 'faculty', label: 'Đơn vị phụ trách' },
      { name: 'program', label: 'Chương trình đào tạo', max: 250 },
      { name: 'major', label: 'Ngành' },
      { name: 'specialization', label: 'Chuyên ngành' },
    ],
  },
];

function displayField(field, value) {
  if (!value) return '—';
  if (field.type === 'date') return value.split('-').reverse().join('/');
  if (field.sensitive) return '•••• ' + value.slice(-4);
  return value;
}

function ProfileSection({ section, data, onSave, disabled }) {
  const { title, icon: Icon, fields } = section;
  const headingId = 'profile-' + fields[0].name;
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const editButton = useRef(null);

  function close() {
    setDraft(null);
    setError('');
    requestAnimationFrame(() => editButton.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    const changes = {};
    for (const [key, raw] of new FormData(event.currentTarget)) {
      const value = raw.trim() || null;
      if (value !== (draft[key] ?? null)) changes[key] = value;
    }
    const changed = Object.keys(changes).length > 0;
    try {
      if (changed) await onSave(changes);
      setNotice(changed ? 'Đã lưu thông tin.' : 'Không có thay đổi để lưu.');
      close();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  return (
    <section aria-labelledby={headingId} className='min-w-0 rounded-card border border-line bg-raised px-4 pb-3 shadow-card'>
      <div className='mb-2 flex min-h-14 items-center justify-between gap-2 border-b border-line'>
        <h2 id={headingId} className='flex items-center gap-2 text-base font-semibold'>
          <Icon className='size-5 shrink-0 text-brand' aria-hidden='true' />{title}
        </h2>
        {!draft && (
          <Button
            ref={editButton}
            size='sm'
            icon={Pencil}
            variant='ghost'
            aria-label={`Sửa ${title.toLowerCase()}`}
            disabled={disabled}
            onClick={() => { setNotice(''); setDraft(data); }}
          >
            Sửa
          </Button>
        )}
      </div>
      {draft ? (
        <form onSubmit={submit} onInput={() => setError('')} autoComplete='off' className='space-y-3'>
          <fieldset disabled={disabled} className='min-w-0 space-y-3'>
            <legend className='sr-only'>{title}</legend>
            {fields.map(({ name, label, options, type, max, pattern, hint }, index) => {
              const control = {
                name, defaultValue: draft[name] ?? '', autoFocus: index === 0,
                className: 'min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-raised px-3 py-2 text-base text-fg',
              };
              return (
                <FormField key={name} id={`private-${name}`} label={label} hint={hint}>
                  {options ? (
                    <select {...control}>
                      <option value=''>Chưa khai báo</option>
                      {options.map(option => <option key={option}>{option}</option>)}
                    </select>
                  ) : (
                    <input {...control} type={type ?? 'text'} maxLength={max ?? 120} pattern={pattern} inputMode={name === 'identityNumber' ? 'numeric' : undefined} />
                  )}
                </FormField>
              );
            })}
          </fieldset>
          {error && <p role='alert' className='text-sm text-danger'>{error}</p>}
          <div className='flex justify-end gap-2'>
            <Button variant='ghost' disabled={disabled} onClick={close}>Hủy</Button>
            <Button type='submit' variant='brand' icon={Save} disabled={disabled}>Lưu</Button>
          </div>
        </form>
      ) : (
        <dl className='divide-y divide-line/60 text-sm'>
          {fields.map(field => (
            <div key={field.name} className='grid grid-cols-[42%_1fr] gap-2 py-2'>
              <dt className='text-fg-2'>{field.label}</dt>
              <dd className='min-w-0 font-medium [overflow-wrap:anywhere]'>{displayField(field, data[field.name])}</dd>
            </div>
          ))}
        </dl>
      )}
      <p role='status' className='mt-1 text-sm text-success empty:hidden'>{notice}</p>
    </section>
  );
}

export default function PrivateProfile({ userId, run, disabled }) {
  const client = useQueryClient();
  const queryKey = [userId, 'private-profile'];
  const profile = useQuery({
    queryKey,
    queryFn: ({ signal }) => api.get('/me/profile', { signal }).then(response => response.data),
    gcTime: 0,
  });

  function save(changes) {
    return run('private-profile', async () => {
      const version = sessionVersion();
      await client.cancelQueries({ queryKey });
      const { data } = await api.patch('/me/profile', changes);
      if (version === sessionVersion()) client.setQueryData(queryKey, data);
    });
  }

  return (
    <Feedback loading={profile.isLoading} error={profile.error} onRetry={() => profile.refetch()}>
      <div className='grid min-w-0 gap-panel md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2'>
        {sections.map(section => (
          <ProfileSection key={section.title} section={section} data={profile.data} onSave={save} disabled={disabled} />
        ))}
      </div>
    </Feedback>
  );
}
