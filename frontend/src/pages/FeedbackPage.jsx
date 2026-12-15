import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { CheckCircle2, Clock3, Download, Inbox, Mail, Paperclip, Plus, RefreshCw, Search, Send, X } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { formatNotificationTime } from '../components/NotificationBell';
import Button from '../components/ui/Button';
import Feedback, { FormField } from '../components/ui/Feedback';
import api, { get, errMsg } from '../lib/api';
import { cn } from '../lib/cn';

const field = 'min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-canvas px-3 py-2 text-sm';
const topics = ['Học tập', 'Đăng ký học phần', 'Điểm và kết quả', 'Điểm danh', 'Báo cáo sự cố', 'Góp ý hệ thống', 'Khác'];
const unitName = item => item.department?.name || item.faculty?.name || 'Phòng quản lý hệ thống';

function Modal({ title, description, children, close, busy = false }) {
  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !busy) close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className='fixed inset-0 z-50 bg-black/50' />
        <Dialog.Content className='fixed left-1/2 top-1/2 z-50 max-h-[94dvh] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-4 shadow-dialog sm:p-6'>
          <div className='flex items-start justify-between gap-2 border-b border-line pb-3'>
            <div className='min-w-0 [overflow-wrap:anywhere]'>
              <Dialog.Title className='text-xl font-semibold'>{title}</Dialog.Title>
              <Dialog.Description className='mt-1 text-sm text-fg-2'>{description}</Dialog.Description>
            </div>
            <Dialog.Close asChild><Button variant='ghost' size='icon' icon={X} disabled={busy} aria-label='Đóng' /></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Compose({ userId, close, onSuccess }) {
  const units = useQuery({
    queryKey: [userId, 'feedback-destinations'],
    queryFn: () => get('/feedback/destinations'),
    staleTime: 0,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (!form.get('body').trim()) return setError('Vui lòng nhập nội dung phản hồi.');
    const files = form.getAll('files').filter(file => file.name);
    if (!files.length) form.delete('files');
    if (files.length > 5 || files.some(file => file.size > 5 * 1024 * 1024)) {
      return setError('Chọn tối đa 5 tệp, mỗi tệp không quá 5 MB.');
    }
    setBusy(true);
    setError('');
    try {
      await api.post('/feedback', form, { timeout: 60_000 });
      onSuccess('Đã gửi phản hồi đến bộ phận xử lý.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title='Gửi phản hồi' description='Nội dung và tệp được chia sẻ với nhân sự của đơn vị bạn chọn.' close={close} busy={busy}>
      <Feedback loading={units.isLoading} error={units.error} onRetry={units.refetch}>
        <form className='mt-4 space-y-4' onSubmit={send}>
          <FormField label='Tiêu đề'>
            <input name='title' maxLength={160} placeholder='Tóm tắt vấn đề' className={field} />
          </FormField>
          <FormField label='Chủ đề' required>
            <select name='topic' className={field} required defaultValue=''>
              <option disabled value=''>Chọn chủ đề</option>
              {topics.map(topic => <option key={topic}>{topic}</option>)}
            </select>
          </FormField>
          <FormField label='Bộ phận xử lý' required hint='Chỉ liệt kê các đơn vị có người khác đang hoạt động để tiếp nhận.'>
            <select name='target' className={field} required defaultValue=''>
              <option disabled value=''>Chọn đơn vị</option>
              {units.data?.system && <option value='SYSTEM'>Phòng quản lý hệ thống</option>}
              {[['Khoa', 'FACULTY', units.data?.faculties], ['Bộ môn', 'DEPARTMENT', units.data?.departments]].map(([label, kind, items]) =>
                items?.length ? (
                  <optgroup label={label} key={kind}>
                    {items.map(item => <option key={item.id} value={kind + ':' + item.id}>{item.name} ({item.code})</option>)}
                  </optgroup>
                ) : null
              )}
            </select>
          </FormField>
          <FormField label='Nội dung phản hồi' required>
            <textarea name='body' className={field} required maxLength={4000} rows={4} placeholder='Mô tả vấn đề và đề xuất của bạn' />
          </FormField>
          <FormField label='Tệp đính kèm' hint='Tối đa 5 tệp PDF, PNG hoặc JPEG. Mỗi tệp tối đa 5 MB.'>
            <input name='files' type='file' accept='.pdf,.png,.jpg,.jpeg' multiple
              className='w-full text-sm text-fg-2 file:mr-2 file:min-h-11 file:cursor-pointer file:rounded-button file:bg-hover file:px-3 file:font-medium file:text-brand' />
          </FormField>
          {error && <p role='alert' className='text-sm text-danger'>{error}</p>}
          <div className='flex justify-end gap-2'>
            <Button variant='outline' disabled={busy} onClick={close}>Hủy</Button>
            <Button type='submit' variant='brand' icon={Send} loading={busy}>Gửi</Button>
          </div>
        </form>
      </Feedback>
    </Modal>
  );
}

function Detail({ item, mine, close, onSuccess }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = '/feedback/' + item.id;

  async function reply(event) {
    event.preventDefault();
    if (busy) return;
    const text = new FormData(event.currentTarget).get('reply').trim();
    if (!text) return setError('Vui lòng nhập câu trả lời.');
    setBusy(true);
    setError('');
    try {
      await api.post(path + '/reply', { reply: text });
      onSuccess('Đã gửi câu trả lời cho người phản hồi.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function download(file) {
    setError('');
    try {
      const { data } = await api.get(path + '/files/' + file.id, { responseType: 'blob', timeout: 60_000 });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(data);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } catch {
      setError('Không tải được tệp. Hãy tải lại danh sách và thử lại.');
    }
  }

  return (
    <Modal title={item.title} description={item.topic + ' · ' + unitName(item)} close={close} busy={busy}>
      <div className='mt-4 space-y-4 text-sm [overflow-wrap:anywhere]'>
        <div>
          <p className='font-semibold'>{item.author.fullName} · {item.author.code}</p>
          <p className='text-fg-2'>{formatNotificationTime(item.createdAt)}</p>
          <p className='mt-2 whitespace-pre-wrap'>{item.body}</p>
          {item.files.map(file => (
            <Button key={file.id} variant='ghost' icon={Download} className='max-w-full text-brand' onClick={() => download(file)}>
              <span className='truncate'>{file.name}</span>
            </Button>
          ))}
        </div>
        {item.reply ? (
          <div className='space-y-2 rounded-card border border-line bg-canvas p-3'>
            <p className='font-semibold text-success'>{item.responder.fullName} đã trả lời</p>
            <p className='text-fg-2'>{formatNotificationTime(item.repliedAt)}</p>
            <p className='whitespace-pre-wrap'>{item.reply}</p>
          </div>
        ) : mine ? <p className='text-fg-2'>Đang chờ đơn vị trả lời.</p> : (
          <form onSubmit={reply} className='space-y-3 border-t border-line pt-3'>
            <FormField label='Nội dung trả lời' required hint='Mỗi phản hồi được trả lời một lần.'>
              <textarea name='reply' rows={4} required maxLength={4000} className={field} />
            </FormField>
            <Button icon={Send} variant='brand' type='submit' loading={busy}>Gửi trả lời</Button>
          </form>
        )}
        {error && <p role='alert' className='text-danger'>{error}</p>}
      </div>
    </Modal>
  );
}

function Status({ answered }) {
  const Icon = answered ? CheckCircle2 : Clock3;
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-input px-2 py-1 text-xs font-medium',
      answered ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning-fg')}>
      <Icon className='size-4' aria-hidden='true' />{answered ? 'Đã trả lời' : 'Chưa trả lời'}
    </span>
  );
}

export default function FeedbackPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [outgoing, setOutgoing] = useState(user.role === 'STUDENT');
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const queryKey = [user.id, 'feedback'];
  const list = useQuery({
    queryKey, queryFn: () => get('/feedback'), staleTime: 0, refetchInterval: 30_000,
  });
  const items = list.data?.items || [];
  const id = params.get('id');
  const selected = items.find(item => item.id === id);
  const sent = item => item.author.id === user.id;
  const search = query.trim().toLocaleLowerCase('vi');
  const filtered = items.filter(item => sent(item) === outgoing &&
    (status === 'all' || Boolean(item.reply) === (status === 'answered')) &&
    [item.title, item.body, item.topic, item.author.fullName, item.author.code, unitName(item), item.reply]
      .some(value => value?.toLocaleLowerCase('vi').includes(search)));

  function close() {
    setComposing(false);
    if (selected && user.role === 'TEACHER') setOutgoing(sent(selected));
    if (id) setParams({}, { replace: true });
  }

  function success(message) {
    if (composing) setOutgoing(true);
    close();
    setQuery('');
    setStatus('all');
    setNotice(message);
    client.invalidateQueries({ queryKey });
  }

  return (
    <div className='space-y-panel'>
      <header className='flex flex-wrap items-center justify-between gap-3'>
        <h1>Phản hồi và báo cáo</h1>
        <div className='flex flex-wrap gap-2'>
          {user.role !== 'ADMIN' && (
            <Button icon={Plus} variant='brand' onClick={() => { setNotice(''); setComposing(true); }}>Thêm mới</Button>
          )}
          <Button icon={RefreshCw} variant='outline' disabled={list.isFetching} onClick={() => { setNotice(''); list.refetch(); }}>Tải lại</Button>
        </div>
      </header>
      {user.role === 'TEACHER' && (
        <div className='flex gap-2'>
          {[[false, 'Đã nhận', Inbox], [true, 'Đã gửi', Mail]].map(([value, label, icon]) =>
            <Button key={label} icon={icon} aria-pressed={outgoing === value} variant={outgoing === value ? 'brand' : 'outline'}
              onClick={() => { setOutgoing(value); setNotice(''); setQuery(''); setStatus('all'); }}>{label}</Button>
          )}
        </div>
      )}
      {notice && <p role='status' className='text-sm font-medium text-success'>{notice}</p>}
      <section aria-label='Danh sách phản hồi' className='min-w-0 rounded-card border border-line bg-raised shadow-card'>
        <div className='flex flex-wrap items-center justify-between gap-3 p-3'>
          <div className='flex flex-wrap items-center gap-1'>
            {[['all', 'Tất cả'], ['waiting', 'Chưa trả lời'], ['answered', 'Đã trả lời']].map(([value, label]) =>
              <Button key={value} size='xs' variant={status === value ? 'brand' : 'ghost'} aria-pressed={status === value}
                onClick={() => setStatus(value)}>{label}</Button>
            )}
          </div>
          <div className='flex min-w-0 flex-wrap items-center gap-3'>
            <label className='relative w-full min-w-0 sm:w-72'>
              <Search className='absolute left-3 top-3 size-5 text-fg-2' aria-hidden='true' />
              <input type='search' placeholder='Tìm nội dung, chủ đề, đơn vị…' aria-label='Tìm phản hồi'
                value={query} onChange={e => setQuery(e.target.value)} className={cn(field, 'pl-10')} />
            </label>
            <span className='text-sm text-fg-2'>Tổng số <strong className='text-fg'>{filtered.length}</strong></span>
          </div>
        </div>
        <Feedback loading={list.isLoading} error={list.error} onRetry={list.refetch}
          empty={!filtered.length} emptyText={query || status !== 'all' ? 'Không có phản hồi phù hợp.' : 'Chưa có phản hồi.'}>
          <table className='block w-full table-fixed text-left text-sm xl:table'>
            <thead className='hidden border-y border-line bg-canvas text-fg-2 xl:table-header-group'>
              <tr>{['Nội dung phản hồi', 'Ngày gửi', 'Chủ đề', 'Bộ phận xử lý', 'Trả lời', 'Thao tác'].map((label, i) =>
                <th key={label} scope='col' className={cn('px-3 py-3 font-medium', i === 0 && 'w-[25%]', i === 4 && 'w-1/5', i === 5 && 'w-32')}>{label}</th>
              )}</tr>
            </thead>
            <tbody className='block divide-y divide-line xl:table-row-group'>
              {filtered.map(item => (
                <tr className='block space-y-2 p-3 align-top [overflow-wrap:anywhere] xl:table-row xl:space-y-0 xl:[&>td]:p-3' key={item.id}>
                  <td className='block xl:table-cell'>
                    <p className='font-semibold'>{item.title}</p>
                    <p className='line-clamp-2 text-fg-2'>{item.body}</p>
                    <div className='mt-1 flex flex-wrap items-center gap-2 text-xs text-fg-2'>
                      {!outgoing && <span>{item.author.fullName} · {item.author.code}</span>}
                      {!!item.files.length && <span className='inline-flex items-center gap-1'><Paperclip className='size-3' />{item.files.length} tệp</span>}
                    </div>
                  </td>
                  <td className='block text-fg-2 xl:table-cell'>{formatNotificationTime(item.createdAt)}</td>
                  <td className='block xl:table-cell'><span className='text-fg-2 xl:hidden'>Chủ đề · </span>{item.topic}</td>
                  <td className='block xl:table-cell'><span className='text-fg-2 xl:hidden'>Gửi tới · </span>{unitName(item)}</td>
                  <td className='block xl:table-cell'>
                    <Status answered={Boolean(item.reply)} />
                    {item.reply && (
                      <>
                        <p className='mt-1 line-clamp-2'>{item.reply}</p>
                        <p className='text-xs text-fg-2'>{item.responder.fullName} · {formatNotificationTime(item.repliedAt)}</p>
                      </>
                    )}
                  </td>
                  <td className='block xl:table-cell'>
                    <Button variant='outline' size='sm' onClick={() => { setNotice(''); setParams({ id: item.id }); }}>
                      {outgoing || item.reply ? 'Chi tiết' : 'Trả lời'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Feedback>
      </section>
      {composing && <Compose userId={user.id} close={close} onSuccess={success} />}
      {selected && <Detail key={selected.id} item={selected} mine={sent(selected)} close={close} onSuccess={success} />}
      {id && !selected && !list.isFetching && list.isSuccess && (
        <Modal title='Không tìm thấy phản hồi' description='Bạn không còn quyền xem hoặc phản hồi không tồn tại.' close={close} />
      )}
    </div>
  );
}
