import { BookCover, categoryOf, CatalogFilters } from './BookCover';
import { rank } from '../lib/search';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Download, ExternalLink, FileText, Library, Megaphone, Plus, RefreshCw, Search, Send } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import api, { get, errMsg } from '../lib/api';
import { cn } from '../lib/cn';
import { formatNotificationTime } from './NotificationBell';
import Button from './ui/Button';
import Feedback, { FormField } from './ui/Feedback';
import Modal from './ui/Modal';

const field = 'min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-canvas px-3 py-2 text-sm';
const accept = '.pdf,.txt,.png,.jpg,.jpeg,.zip,.pptx,.docx,.xlsx,.csv';
const megabyte = 1024 * 1024;
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

function formatFileSize(bytes) {
  const index = bytes >= megabyte ? 2 : bytes >= 1024 ? 1 : 0;
  return number.format(bytes / 1024 ** index) + ' ' + ['B', 'KB', 'MB'][index];
}

function Compose({ endpoint, classId, announcement, contextName, close, published }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const busy = progress !== null;
  const limit = announcement ? 10 : 50;
  const description = contextName
    ? 'Sinh viên lớp ' + contextName + ' sẽ nhận được thông báo.'
    : 'Tài liệu thư viện sẽ hiển thị cho tất cả sinh viên.';

  async function publish(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (!form.get('title').trim()) return setError('Vui lòng nhập tiêu đề.');
    const file = form.get('file');
    if (!file.name) form.delete('file');
    else if (!file.size || file.size >= limit * megabyte) {
      return setError(`Vui lòng chọn tệp có nội dung và nhỏ hơn ${limit} MB.`);
    }
    if (classId) form.set('classId', classId);
    if (!form.get('message').trim()) {
      if (announcement) return setError('Vui lòng nhập nội dung thông báo.');
      form.delete('message');
    }
    if (!announcement) {
      const url = form.get('url').trim();
      if (!url && !file.name) return setError('Chọn tệp hoặc nhập liên kết tài liệu.');
      if (!url) form.delete('url');
      else if (!/^https?:\/\//i.test(url)) return setError('Liên kết cần bắt đầu bằng https:// hoặc http://.');
    }
    setProgress(0);
    setError('');
    try {
      await api.post(endpoint, form, {
        timeout: 300_000,
        onUploadProgress: ({ progress }) => setProgress(Math.round((progress || 0) * 100)),
      });
      published();
    } catch (err) {
      setProgress(null);
      setError(errMsg(err));
    }
  }

  return (
    <Modal title={announcement ? 'Đăng thông báo' : classId ? 'Chia sẻ tài liệu' : 'Thêm tài liệu thư viện'}
      description={description} busy={busy} close={close}>
      <form onSubmit={publish} className='mt-4 space-y-4'>
        <fieldset disabled={busy} className='min-w-0 space-y-4'>
          <FormField label='Tiêu đề' required>
            <input className={field} name='title' required maxLength={160} />
          </FormField>
          <FormField label={announcement ? 'Nội dung thông báo' : 'Lời nhắn'} required={announcement}>
            <textarea className={field} name='message' rows={4} required={announcement} maxLength={4000} />
          </FormField>
          {!announcement && (
            <FormField label='Liên kết tài liệu' hint='Chọn tệp, nhập liên kết hoặc gửi cả hai.'>
              <input className={field} type='url' name='url' placeholder='https://' maxLength={2048} />
            </FormField>
          )}
          <FormField label='Tệp đính kèm' hint={`Một tệp dưới ${limit} MB. Hỗ trợ PDF, PNG, JPEG, ZIP, PPTX, DOCX, XLSX và TXT/CSV UTF-8.`}>
            <input type='file' name='file' accept={accept}
              className='w-full text-sm text-fg-2 file:mr-2 file:min-h-11 file:cursor-pointer file:rounded-button file:bg-hover file:px-3 file:font-medium file:text-brand' />
          </FormField>
        </fieldset>
        {error && <p role='alert' className='text-sm text-danger'>{error}</p>}
        <div className='flex flex-wrap items-center justify-end gap-2'>
          {busy && <span role='status' className='mr-auto text-sm text-fg-2'>{progress < 100 ? 'Đang tải lên ' + progress + '%' : 'Đang lưu…'}</span>}
          <Button variant='outline' onClick={close} disabled={busy}>Hủy</Button>
          <Button type='submit' variant='brand' icon={Send} loading={busy}>Đăng</Button>
        </div>
      </form>
    </Modal>
  );
}

function Entry({ item, announcement, selected, aggregate }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const Icon = announcement ? Megaphone : item.class ? FileText : Library;
  async function download() {
    setBusy(true);
    setError('');
    try {
      const resource = announcement ? 'announcements' : 'materials';
      const { data } = await api.get(`/${resource}/${item.id}/file`, { responseType: 'blob', timeout: 300_000 });
      const anchor = document.createElement('a');
      anchor.href = URL.createObjectURL(data);
      anchor.download = item.fileName;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
    } catch {
      setError('Không thể tải tệp. Hãy thử lại hoặc kiểm tra quyền truy cập lớp.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={cn('flex min-w-0 flex-col gap-2 rounded-card border bg-raised p-4 shadow-card [overflow-wrap:anywhere]',
      selected ? 'border-brand ring-1 ring-brand' : 'border-line')}>
      {aggregate && <BookCover item={item} />}
      <div className='flex items-center gap-2 text-xs font-medium text-brand'>
        <Icon size={17} className='shrink-0' aria-hidden='true' />
        {announcement ? 'Thông báo lớp' : item.class ? item.class.code + ' · ' + item.class.name : 'Thư viện'}
      </div>
      <h3 className='text-base font-semibold'>{item.title}</h3>
      <p className='text-xs text-fg-2'>{item.author.fullName} · {formatNotificationTime(item.createdAt)}</p>
      {item.message && <p className='whitespace-pre-wrap text-sm'>{item.message}</p>}
      {item.fileName && <p className='text-sm text-fg-2'>{item.fileName} · {formatFileSize(item.fileSize)}</p>}
      {(item.fileName || item.url) && (
        <div className='mt-auto flex flex-wrap items-center gap-2 pt-1'>
          {item.fileName && <Button icon={Download} loading={busy} size='sm' variant='brand' onClick={download}>Tải về</Button>}
          {/^https?:\/\//i.test(item.url) && (
            <Button href={item.url} target='_blank' rel='noopener noreferrer' icon={ExternalLink} variant='outline' size='sm'>Mở liên kết</Button>
          )}
        </div>
      )}
      {error && <p role='alert' className='text-sm text-danger'>{error}</p>}
    </li>
  );
}

function Entries({ items, selectedId, announcement, aggregate }) {
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const source = items.filter(item => !filter || (filter === 'course') === Boolean(item.class));
  const matches = source.filter(item => !category || categoryOf(item) === category)
    .map(item => ({ item, score: rank(search, [item.title, item.message, item.author.fullName, item.fileName, item.class?.code, item.class?.name]) }))
    .filter(row => Number.isFinite(row.score)).sort((a, b) => a.score - b.score).map(row => row.item);
  const selected = items.find(item => item.id === selectedId);
  if (selected && matches.includes(selected)) {
    matches.splice(matches.indexOf(selected), 1);
    matches.unshift(selected);
  }

  return (
    <>
      {selectedId && !selected && <p role='status' className='text-sm text-fg-2'>Nội dung bạn chọn không còn khả dụng.</p>}
      {items.length > 0 && (
        <div className='flex flex-wrap items-center gap-2'>
          {aggregate && [['', 'Tất cả'], ['course', 'Từ lớp học'], ['library', 'Thư viện']].map(([key, label]) => (
            <Button key={key} size='sm' variant={filter === key ? 'brand' : 'outline'} aria-pressed={filter === key}
              onClick={() => { setFilter(key); setCategory(''); }}>{label}</Button>
          ))}
          <label className='relative w-full sm:ml-auto sm:w-80'>
            <Search size={17} className='absolute left-3 top-3.5 text-fg-2' aria-hidden='true' />
            <input type='search' className={cn(field, 'bg-raised pl-9')} value={search} onChange={e => setSearch(e.target.value)}
              aria-label={announcement ? 'Tìm thông báo lớp' : 'Tìm tài liệu'}
              placeholder={announcement ? 'Tìm thông báo lớp…' : 'Tìm theo tiêu đề, tệp, lớp…'} />
          </label>
        </div>
      )}
      <div className='flex min-w-0 flex-col gap-3 lg:flex-row'>
        {aggregate && <CatalogFilters items={source} category={category} setCategory={setCategory} />}
        <div className='min-w-0 flex-1'>
        {aggregate && <p className='mb-2 text-sm font-medium text-fg-2' aria-live='polite'>{matches.length} tài liệu</p>}
      {matches.length ? (
        <ul className={cn('grid gap-panel', aggregate ? 'sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4' : !announcement && 'md:grid-cols-2')}>
          {matches.map(item => <Entry aggregate={aggregate} key={item.id} item={item} announcement={announcement} selected={selected === item} />)}
        </ul>
      ) : (
        <Feedback empty={items.length ? 'Không tìm thấy nội dung phù hợp.' : announcement ? 'Chưa có thông báo lớp.' : 'Chưa có tài liệu.'} />
      )}
        </div>
      </div>
    </>
  );
}

export default function LearningPanel({ roomId, classId, contextName }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const [compose, setCompose] = useState(false);
  const [notice, setNotice] = useState('');
  const announcement = Boolean(roomId);
  const aggregate = !classId && !announcement;
  const canPublish = aggregate ? user.role === 'ADMIN' : user.role === 'TEACHER';
  const endpoint = announcement ? `/homerooms/${roomId}/announcements` : '/materials';
  const selectedId = params.get('id');
  const query = useQuery({
    queryKey: [user.id, endpoint, classId, selectedId],
    gcTime: 0,
    queryFn: () => get(endpoint, classId ? { classId } : undefined),
    refetchOnMount: 'always',
  });
  const Heading = aggregate ? 'h1' : 'h2';
  function published() {
    setCompose(false);
    setNotice(announcement ? 'Đã đăng thông báo.' : 'Đã đăng tài liệu.');
    void client.invalidateQueries({ queryKey: [user.id, endpoint] });
  }

  return (
    <section className='min-w-0 space-y-panel'>
      <header className='flex flex-wrap items-center justify-between gap-2'>
        <Heading className='[overflow-wrap:anywhere]'>{announcement ? 'Thông báo lớp ' + contextName : 'Tài liệu học tập'}</Heading>
        <div className='flex flex-wrap items-center gap-2'>
          {canPublish && (
            <Button icon={Plus} variant='brand' onClick={() => { setNotice(''); setCompose(true); }}>
              {announcement ? 'Đăng thông báo' : classId ? 'Chia sẻ tài liệu' : 'Thêm tài liệu thư viện'}
            </Button>
          )}
          <Button icon={RefreshCw} variant='outline' size='icon' aria-label={announcement ? 'Làm mới thông báo lớp' : 'Làm mới tài liệu'}
            loading={query.isFetching} onClick={() => query.refetch()} />
        </div>
      </header>
      {notice && <p role='status' className='text-sm text-brand'>{notice}</p>}
      <Feedback loading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
        <Entries key={selectedId} items={query.data?.items || []} selectedId={selectedId} announcement={announcement} aggregate={aggregate} />
      </Feedback>
      {compose && <Compose endpoint={endpoint} classId={classId} announcement={announcement} contextName={contextName}
        close={() => setCompose(false)} published={published} />}
    </section>
  );
}
