import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, ImagePlus, ScanLine } from 'lucide-react';
import jsQR from 'jsqr';
import { useAuth } from '../auth/AuthProvider';
import api, { errMsg } from '../lib/api';
import { formatDate } from '../lib/classes';
import Button from '../components/ui/Button';

function decode(source, width, height) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1200 / Math.max(width, height));
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = jsQR(image.data, image.width, image.height);
  if (!result) return null;
  // Không điều hướng đến địa chỉ trong ảnh, chỉ lấy mã và gửi đến API của ứng dụng.
  const url = new URL(result.data);
  if (url.pathname !== '/diem-danh' || !/^#[\w-]{43}$/.test(url.hash)) throw new Error();
  return url.hash.slice(1);
}

function Scanner({ onScan }) {
  const video = useRef(null);
  const file = useRef(null);
  const [camera, setCamera] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!camera) return;
    let stream;
    let timer;
    let stopped = false;
    function stop() {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach(track => track.stop());
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) return stop();
        const player = video.current;
        player.srcObject = stream;
        await player.play();
        if (stopped) return;
        timer = setInterval(() => {
          if (!player.videoWidth) return;
          try {
            const token = decode(player, player.videoWidth, player.videoHeight);
            if (token) {
              stop();
              onScan(token);
            }
          } catch {
            setError('Mã này không phải mã điểm danh hoctap.');
            setCamera(false);
          }
        }, 350);
      } catch {
        if (stopped) return;
        setCamera(false);
        setError('Không mở được camera. Hãy kiểm tra quyền camera, dùng HTTPS hoặc chọn ảnh QR.');
      }
    }
    start();
    return stop;
  }, [camera, onScan]);

  async function readImage(event) {
    const image = event.target.files?.[0];
    if (!image) return;
    event.target.value = '';
    setCamera(false);
    setError('');
    let bitmap;
    try {
      bitmap = await createImageBitmap(image);
      const token = decode(bitmap, bitmap.width, bitmap.height);
      if (!token) throw new Error();
      onScan(token);
    } catch {
      setError('Không đọc được mã điểm danh. Chọn ảnh rõ nét có đủ bốn góc của mã QR.');
    } finally {
      bitmap?.close();
    }
  }

  return (
    <>
      {camera ? <video ref={video} muted playsInline className='mx-auto max-h-[45dvh] rounded-card' /> :
        <ScanLine className='mx-auto h-20 w-20 text-brand' strokeWidth={1.3} aria-hidden='true' />}
      <p className='text-sm text-fg-2'>Đưa mã giảng viên đang chiếu vào khung hình hoặc chọn ảnh có mã QR. Ảnh chỉ được xử lý trên thiết bị.</p>
      <div className='flex flex-wrap justify-center gap-2'>
        <Button variant='brand' icon={Camera} onClick={() => { setError(''); setCamera(!camera); }}>
          {camera ? 'Tắt camera' : 'Mở camera'}
        </Button>
        <input hidden ref={file} type='file' accept='image/*' onChange={readImage} aria-label='Ảnh QR' />
        <Button variant='outline' icon={ImagePlus} onClick={() => file.current.click()}>Chọn ảnh QR</Button>
      </div>
      {error && <p role='alert' className='text-danger'>{error}</p>}
    </>
  );
}

export default function ScanPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const client = useQueryClient();
  const [token, setToken] = useState(() => hash.slice(1));
  const [lesson, setLesson] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (hash) navigate('/diem-danh', { replace: true });
  }, [hash, navigate]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    api.post('/attendance/qr', { token, confirm: false }, { signal: controller.signal })
      .then(({ data }) => setLesson(data))
      .catch(err => { if (!controller.signal.aborted) setError(errMsg(err)); });
    return () => controller.abort();
  }, [token]);

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/attendance/qr', { token, confirm: true });
      setLesson(data);
      client.invalidateQueries({ queryKey: [user.id, 'attendance', data.classId] });
      client.invalidateQueries({ queryKey: [user.id, 'dashboard'] });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className='mx-auto max-w-xl space-y-5 rounded-card border border-line bg-raised p-5 text-center shadow-card md:mt-10 md:p-8'>
      <h1>Điểm danh QR</h1>
      {!token && <Scanner onScan={setToken} />}
      {token && !lesson && !error && <p role='status'>Đang kiểm tra buổi học…</p>}
      {lesson && (
        <>
          <div className='space-y-2 rounded-card bg-canvas p-4 [overflow-wrap:anywhere]'>
            <p className='font-semibold text-brand'>{lesson.code}</p>
            <h2 className='text-xl'>{lesson.name}</h2>
            <p>Buổi {formatDate(lesson.date)}</p>
            <p className='text-sm text-fg-2'>{user.fullName} · {user.code}</p>
          </div>
          {lesson.present ? (
            <>
              <p role='status' className='flex items-center justify-center gap-2 font-semibold text-success'>
                <CheckCircle2 />Đã ghi nhận có mặt
              </p>
              <Button variant='brand' to={`/lop-cua-toi/${lesson.classId}?tab=attendance`}>Xem lịch sử điểm danh</Button>
            </>
          ) : <Button variant='brand' loading={busy} onClick={confirm}>Xác nhận điểm danh</Button>}
        </>
      )}
      {error && <p role='alert' className='text-danger'>{error}</p>}
      {token && <div><Button variant='ghost' disabled={busy} onClick={() => {
        setToken('');
        setLesson(null);
        setError('');
      }}>Quét mã khác</Button></div>}
    </div>
  );
}
