import { startTransition, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { FilterX, Search, SlidersHorizontal, X } from 'lucide-react';
import Button from './ui/Button';
import ClassFilters from './ClassFilters';
import { MAX_SEARCH_LENGTH, useClassesQuery } from '../lib/classes';

const empty = { q: '', academicYear: '', semester: '', isOpen: '' };

export default function ClassFilterDialog({ userId, targetPath, searchValue }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState(empty);
  const { data, isLoading, isError } = useClassesQuery(userId, {}, { enabled: open });
  const params = new URLSearchParams(location.pathname === targetPath ? location.search : '');
  const active = ['academicYear', 'semester', 'isOpen'].some(key => params.has(key));

  function handleOpen(next) {
    if (next) {
      setFilters({
        q: searchValue,
        academicYear: params.get('academicYear') || '',
        semester: params.get('semester') || '',
        isOpen: ['true', 'false'].includes(params.get('isOpen')) ? params.get('isOpen') : '',
      });
    }
    setOpen(next);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value.trim()) query.set(key, value.trim());
    }
    // Đóng hộp lọc cùng lúc trang đích sẵn sàng để không mở lại với URL cũ.
    startTransition(() => {
      navigate({ pathname: targetPath, search: query.toString() });
      setOpen(false);
    });
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpen}>
      <Dialog.Trigger asChild>
        <Button variant={active ? 'brand' : 'outline'} size='icon' icon={SlidersHorizontal}
          aria-label='Bộ lọc lớp học phần' title='Bộ lọc lớp học phần' />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className='fixed inset-0 z-40 bg-black/40' />
        <Dialog.Content aria-describedby={undefined}
          className='fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-line bg-raised p-4 text-fg shadow-lg'>
          <div className='mb-3 flex items-center justify-between gap-3'>
            <Dialog.Title className='text-lg font-semibold'>Bộ lọc lớp học phần</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant='ghost' size='icon' aria-label='Đóng' icon={X} />
            </Dialog.Close>
          </div>
          <form onSubmit={handleSubmit} className='space-y-3'>
            <input type='search' aria-label='Từ khóa' value={filters.q} maxLength={MAX_SEARCH_LENGTH}
              onChange={event => setFilters({ ...filters, q: event.target.value })}
              placeholder='Mã lớp hoặc tên học phần'
              className='min-h-11 w-full rounded-input border border-line-2 bg-canvas px-3 py-2 text-sm text-fg placeholder:text-fg-2 focus:border-brand' />
            <div className='grid gap-3 sm:grid-cols-2 sm:[&>label:last-child]:col-span-2'>
              <ClassFilters terms={data?.terms} values={filters} disabled={isLoading || isError}
                onChange={patch => setFilters({ ...filters, ...patch })} />
            </div>
            {isError && <p role='alert' className='text-sm text-danger'>Không tải được năm học và học kỳ.</p>}
            <div className='flex flex-wrap justify-end gap-2'>
              <Button variant='ghost' icon={FilterX} onClick={() => setFilters(empty)}>Xóa bộ lọc</Button>
              <Button type='submit' variant='brand' icon={Search}>Tìm kiếm</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
