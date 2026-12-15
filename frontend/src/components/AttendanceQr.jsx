import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, RefreshCw, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider';
import api, { errMsg } from '../lib/api';
import { formatDate } from '../lib/classes';
import Button from './ui/Button';

export default function AttendanceQr({ classId, session, disabled, rows, onActive }) {
  const client = useQueryClient();
  const { user } = useAuth();
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  const current = useRef(null);
  const path = `/classes/${classId}/sessions/${session.id}/qr`;
  const seconds = qr ? Math.max(0, Math.ceil((Date.parse(qr.expiresAt) - now) / 1000)) : 0;

  useEffect(() => {
    if (!qr) return;
    if (!seconds) {
      onActive(false);
      return;
    }
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [qr, now, seconds, onActive]);

  useEffect(() => {
    let mounted = true;
    current.current = { active: () => mounted, token: null };
    const handle = current.current;
    return () => {
      mounted = false;
      if (handle.token) {
        api.delete(path, { data: { token: handle.token } }).catch(() => {});
        onActive(false);
      }
    };
  }, [path, onActive]);

  async function change(open) {
    if (busy) return;
    const handle = current.current;
    setBusy(true);
    setError('');
    try {
      if (open) {
        const { data } = await api.post(path);
        if (!handle.active()) {
          await api.delete(path, { data: { token: data.token } });
          return;
        }
        handle.token = data.token;
        setNow(Date.now());
        setQr(data);
      } else {
        await api.delete(path, { data: { token: handle.token } });
        handle.token = null;
        setQr(null);
        for (const scope of ['attendance', 'stats', 'dashboard']) {
          client.invalidateQueries({ queryKey: [user.id, scope] });
        }
      }
      onActive(open);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root open={Boolean(qr)} onOpenChange={change}>
      <div className='mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3'>
        <Dialog.Trigger asChild>
          <Button variant='brand' icon={QrCode} disabled={disabled} loading={busy && !qr}>Chiếu mã QR</Button>
        </Dialog.Trigger>
        <p className='text-sm text-fg-2'>
          {disabled ? 'Lưu hoặc tải lại điểm danh trước khi chiếu mã.' : 'Mã có hiệu lực 5 phút cho buổi đã chọn.'}
        </p>
        {!qr && error && <p role='alert' className='text-danger'>{error}</p>}
      </div>
      {qr && (
        <Dialog.Portal>
          <Dialog.Overlay className='fixed inset-0 z-50 bg-canvas' />
          <Dialog.Content className='fixed inset-0 z-50 flex flex-col items-center gap-4 overflow-y-auto p-4 text-center'>
            <Dialog.Title className='mt-auto text-xl font-bold md:text-3xl [overflow-wrap:anywhere]'>
              {qr.code} · {qr.name}
            </Dialog.Title>
            <Dialog.Description className='text-fg-2 md:text-lg'>
              Buổi {formatDate(session.date)} · Quét mã và xác nhận bằng tài khoản sinh viên
            </Dialog.Description>
            {seconds > 0 ? (
              <QRCodeSVG
                value={`${window.location.origin}/diem-danh#${qr.token}`}
                level='M' marginSize={4} size={600} role='img' aria-label='Mã QR điểm danh'
                className='h-auto w-[min(90vw,57dvh)] shrink-0 rounded-card'
              />
            ) : <p className='py-12 text-2xl font-semibold text-danger'>Mã đã hết hạn</p>}
            <div className='flex flex-wrap justify-center gap-5 text-lg font-semibold tabular-nums md:text-2xl'>
              <span className='text-brand'>Còn {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
              <span aria-live='polite'>Có mặt {rows.filter(row => row.status === 'PRESENT').length}/{rows.length}</span>
            </div>
            {error && <p role='alert' className='text-danger'>{error}</p>}
            <div className='mb-auto flex flex-wrap justify-center gap-2'>
              <Button variant='outline' icon={RefreshCw} disabled={busy} onClick={() => change(true)}>Cấp mã mới</Button>
              <Dialog.Close asChild>
                <Button variant='brand' icon={X} disabled={busy}>Đóng điểm danh QR</Button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}
