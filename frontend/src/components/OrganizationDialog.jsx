import { useState } from 'react';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import { Pencil, Plus, Save, X } from 'lucide-react';
import api, { errMsg } from '../lib/api';
import Button from './ui/Button';
import { FormField } from './ui/Feedback';

const fieldStyle = 'min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-canvas px-3 py-2 text-sm';
const label = item => item.code + ' · ' + (item.name || item.fullName || item.cohort);

function Pick({ title, items, value, setValue, optional, hint, disabled = false }) {
  return (
    <FormField label={title} required={!optional} hint={hint}>
      <select required={!optional} className={fieldStyle} value={value} disabled={disabled}
        onChange={event => setValue(event.target.value)}>
        <option value=''>{optional ? 'Chưa phân công' : 'Chọn ' + title.toLowerCase()}</option>
        {items.map(item => <option key={item.id} value={item.id}>{label(item)}</option>)}
      </select>
    </FormField>
  );
}

function OrganizationForm({ kind, record, data, onClose, saving, onSave, error, initialFaculty }) {
  const editingCredits = kind === 'majors' && record;
  const isRoom = kind === 'homerooms';
  const isStudent = kind === 'students';
  const isTeacher = kind === 'teachers';
  const isCourse = kind === 'classes';
  const isAssignment = isStudent || isTeacher || isCourse;
  const [facultyId, setFacultyId] = useState(() => {
    if (!record) return initialFaculty;
    if (isTeacher) return record.facultyId || '';
    if (isCourse) return data.departments.find(row => row.id === record.departmentId)?.facultyId || '';
    return data.majors.find(row => row.id === record.majorId)?.facultyId || '';
  });
  const [majorId, setMajorId] = useState(record?.majorId || '');
  const [departmentId, setDepartmentId] = useState(record?.departmentId || '');
  const [homeroomId, setHomeroomId] = useState(record?.homeroomId || '');
  const [advisorId, setAdvisorId] = useState(record?.advisorId || '');
  const advisors = data.users.filter(row => row.role === 'TEACHER' && !row.locked && row.facultyId === facultyId);
  const majors = data.majors.filter(row => row.facultyId === facultyId);
  const departments = data.departments.filter(row => row.facultyId === facultyId);
  const rooms = data.homerooms.filter(row => row.majorId === majorId);

  function changeFaculty(id) {
    setFacultyId(id);
    setMajorId('');
    setDepartmentId('');
    setHomeroomId('');
    setAdvisorId('');
  }

  function submit(event) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const code = fields.get('code')?.trim();
    const name = fields.get('name')?.trim();
    if (kind === 'majors') {
      const totalCredits = Number(fields.get('totalCredits'));
      return onSave(record ? { totalCredits } : { code, name, facultyId, totalCredits });
    }
    if (isRoom) return onSave({ code, cohort: fields.get('cohort').trim(), majorId, advisorId });
    if (isStudent) return onSave({ majorId, homeroomId: homeroomId || null });
    if (isTeacher) return onSave({ facultyId, departmentIds: fields.getAll('departmentIds') });
    if (isCourse) return onSave({ departmentId });
    onSave(kind === 'faculties' ? { code, name } : { code, name, facultyId });
  }

  return (
    <form className='mt-4 space-y-4' onSubmit={submit}>
      <fieldset disabled={saving} className='min-w-0 space-y-3'>
        {!isAssignment && !editingCredits && (
          <>
            <FormField label='Mã' required hint='Dùng chữ cái không dấu, chữ số, dấu chấm, gạch dưới hoặc gạch ngang.'>
              <input name='code' required pattern='[A-Za-z0-9._\-]+' maxLength={40}
                className={fieldStyle} defaultValue={record?.code} />
            </FormField>
            <FormField label={isRoom ? 'Khóa sinh viên' : 'Tên'} required>
              <input name={isRoom ? 'cohort' : 'name'} required maxLength={isRoom ? 40 : 150}
                className={fieldStyle} defaultValue={record?.cohort} />
            </FormField>
          </>
        )}
        {kind === 'majors' && (
          <FormField label='Tổng tín chỉ chương trình' required>
            <input name='totalCredits' type='number' min='1' required className={fieldStyle} defaultValue={record?.totalCredits ?? 130} />
          </FormField>
        )}
        {kind !== 'faculties' && !editingCredits && (
          <Pick title='Khoa' items={data.faculties} value={facultyId} setValue={changeFaculty}
            hint={!data.faculties.length ? 'Hãy tạo khoa trước.' : undefined} />
        )}
        {(isRoom || isStudent) && (
          <Pick title='Ngành' items={majors} value={majorId} disabled={!facultyId}
            setValue={id => { setMajorId(id); setHomeroomId(''); }}
            hint={facultyId && !majors.length ? 'Khoa này chưa có ngành.' : undefined} />
        )}
        {isRoom && (
          <Pick title='Cố vấn học tập' items={advisors} value={advisorId} setValue={setAdvisorId} disabled={!facultyId}
            hint={facultyId && !advisors.length ? 'Hãy phân công giảng viên cho khoa này trước.' : 'Chỉ chọn giảng viên đang hoạt động thuộc khoa quản lý ngành.'} />
        )}
        {isStudent && (
          <Pick title='Lớp hành chính' items={rooms} value={homeroomId} setValue={setHomeroomId} optional disabled={!majorId}
            hint={majorId && !rooms.length ? 'Ngành này chưa có lớp hành chính.' : 'Sinh viên chỉ thuộc một ngành và tối đa một lớp hành chính.'} />
        )}
        {isTeacher && (
          <fieldset className='min-w-0 space-y-2'>
            <legend className='text-sm font-medium'>Bộ môn giảng dạy</legend>
            <p className='text-xs text-fg-2'>
              {data.departments.length ? 'Có thể chọn nhiều bộ môn, kể cả ở khoa khác. Giảng viên sẽ nhận phản hồi của các bộ môn đã chọn.' : 'Chưa có bộ môn.'}
            </p>
            {data.departments.length > 0 && (
              <div className='max-h-60 divide-y divide-line overflow-y-auto rounded-input border border-line'>
                {data.departments.map(item => (
                  <label key={item.id} className='flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-hover/40'>
                    <input type='checkbox' name='departmentIds' value={item.id} defaultChecked={record.departmentIds.includes(item.id)}
                      className='size-4 shrink-0 accent-brand' />
                    <span className='min-w-0 [overflow-wrap:anywhere]'>
                      {label(item)}
                      <span className='block text-xs text-fg-2'>{data.faculties.find(f => f.id === item.facultyId)?.name}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        )}
        {isCourse && (
          <Pick title='Bộ môn' items={departments} value={departmentId} setValue={setDepartmentId}
            disabled={!facultyId}
            hint={facultyId && !departments.length ? 'Khoa này chưa có bộ môn.' : 'Có thể chọn bộ môn thuộc khoa khác với giảng viên giảng dạy.'} />
        )}
      </fieldset>
      {error && <p role='alert' className='text-sm text-danger'>{errMsg(error)}</p>}
      <div className='flex justify-end gap-2 border-t border-line pt-3'>
        <Button variant='ghost' disabled={saving} onClick={onClose}>Hủy</Button>
        <Button type='submit' variant='brand' icon={Save} loading={saving}>Lưu</Button>
      </div>
    </form>
  );
}

export default function OrganizationDialog({ data, kind, title, record, onSaved, initialFaculty, userId }) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const action = !record ? 'Thêm ' + title.toLowerCase() : kind === 'homerooms' ? 'Sửa lớp hành chính' : kind === 'majors' ? 'Sửa tổng tín chỉ' : 'Phân công';
  const route = ['students', 'teachers'].includes(kind) ? 'users' : kind;
  const path = '/organization/' + route;
  const save = useMutation({
    mutationFn: body => record ? api.put(path + '/' + record.id, body) : api.post(path, body),
    onSuccess: async () => {
      await Promise.all(['organization', 'homerooms', 'feedback'].map(scope =>
        client.invalidateQueries({ queryKey: [userId, scope] })
      ));
      setOpen(false);
      onSaved(record ? 'Đã cập nhật ' + record.code + '.' : 'Đã thêm ' + title.toLowerCase() + '.');
    },
  });

  return (
    <Dialog.Root open={open} onOpenChange={next => {
      if (save.isPending) return;
      save.reset();
      setOpen(next);
    }}>
      <Dialog.Trigger asChild>
        <Button variant={record ? 'outline' : 'brand'} size='sm' icon={record ? Pencil : Plus}
          aria-label={record ? action + ' ' + record.code : action}>
          {action}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className='fixed inset-0 z-50 bg-black/50' />
        <Dialog.Content className='fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-4 shadow-dialog sm:p-6'>
          <div className='flex items-center justify-between gap-2'>
            <Dialog.Title className='text-xl'>{action}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant='ghost' size='icon' aria-label='Đóng' icon={X} disabled={save.isPending} />
            </Dialog.Close>
          </div>
          <Dialog.Description className='text-sm text-fg-2 [overflow-wrap:anywhere]'>
            {record ? label(record) : 'Các trường có dấu * là bắt buộc.'}
          </Dialog.Description>
          <OrganizationForm kind={kind} record={record} data={data} initialFaculty={initialFaculty}
            onClose={() => setOpen(false)} saving={save.isPending} error={save.error} onSave={save.mutate} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
