import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import Button from './Button';

export default function Modal({ title, description, children, close, busy = false }) {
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
