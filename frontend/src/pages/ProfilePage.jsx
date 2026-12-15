import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LockKeyhole, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import Button from '../components/ui/Button';
import api, { errMsg, sessionVersion } from '../lib/api';
import PrivateProfile from '../components/PrivateProfile';
import { AccountForm } from './AuthPage';

const roleLabels = {
  STUDENT: 'Sinh viên',
  TEACHER: 'Giảng viên',
  ADMIN: 'Quản trị viên',
};

function Affiliation({ user }) {
  const { data, isError, refetch } = useQuery({
    queryKey: [user.id, 'my-organization'],
    queryFn: () => api.get('/me/organization').then(res => res.data),
    refetchOnMount: 'always',
  });
  const student = user.role === 'STUDENT';
  return (
    <section className='space-y-3 rounded-card border border-line bg-raised p-4 shadow-card'>
      <h2 className='text-base font-semibold'>Đơn vị đào tạo</h2>
      {isError ? <Button onClick={() => refetch()}>Tải lại thông tin</Button> : !data ? <p>Đang tải…</p> : (
        <dl className='space-y-2 text-sm [overflow-wrap:anywhere]'>
          {[
            ['Khoa', data.faculty?.name],
            student ? ['Ngành', data.major?.name] : ['Bộ môn', data.departments.map(d => d.name).join(', ')],
            ...(student ? [['Lớp hành chính', data.homeroom?.code]] : []),
          ].map(([label, value]) => (
            <div key={label} className='grid grid-cols-[36%_1fr] gap-2'>
              <dt className='text-fg-2'>{label}</dt>
              <dd className='font-medium'>{value || 'Chưa phân công'}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className='text-xs text-fg-2'>Liên hệ quản trị viên nếu cần điều chỉnh thông tin này.</p>
    </section>
  );
}

export default function ProfilePage() {
  const { user, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const active = useRef(false);
  const [operation, setOperation] = useState('');
  const [saved, setSaved] = useState(null);
  const [refreshError, setRefreshError] = useState('');

  if (!user) return null;
  const profile = saved ?? user;

  async function run(name, action) {
    if (active.current) return;
    active.current = true;
    setOperation(name);
    try {
      return await action();
    } finally {
      active.current = false;
      setOperation('');
    }
  }

  async function reloadProfile() {
    setRefreshError('');
    try {
      const updated = await refresh();
      if (updated) setSaved(null);
    } catch (error) {
      setRefreshError(`Đã lưu hồ sơ nhưng chưa thể đồng bộ thông tin tài khoản. ${errMsg(error)}`);
    }
  }

  function saveProfile(input) {
    return run('profile', async () => {
      const changes = {};
      for (const key of ['fullName', 'email', 'phone']) {
        if (input[key] !== profile[key]) changes[key] = input[key];
      }
      if (!Object.keys(changes).length) return 'Không có thay đổi để lưu.';
      const version = sessionVersion();
      const { data } = await api.patch('/me', changes);
      if (version !== sessionVersion()) return;
      setSaved(data);
      queryClient.setQueryData([user.id, 'me'], data);
      void queryClient.invalidateQueries({ queryKey: [user.id] });
      await reloadProfile();
      return 'Đã lưu thay đổi hồ sơ.';
    });
  }

  function changePassword(input) {
    return run('password', async () => {
      await api.put('/me/password', input);
      navigate('/dang-nhap', { replace: true, state: { passwordChanged: true } });
    });
  }

  return (
    <div className='w-full space-y-panel pb-6'>
      <header className='flex flex-wrap items-center justify-between gap-3'>
        <div className='min-w-0 space-y-1'>
          <h1>Hồ sơ cá nhân</h1>
          <p className='break-words text-sm text-fg-2'>Thông tin bổ sung là tùy chọn và chỉ hiển thị cho bạn. Để trống rồi lưu để xóa một mục.</p>
        </div>
        <Button variant='outline' icon={LogOut} disabled={Boolean(operation)} loading={operation === 'logout'} onClick={() => run('logout', logout)}>Đăng xuất</Button>
      </header>
      <div className='grid min-w-0 items-start gap-panel lg:grid-cols-3 2xl:grid-cols-4'>
        <div className='min-w-0 space-y-panel'>
          <section aria-labelledby='profile-title' className='min-w-0 space-y-4 rounded-card border border-line bg-raised p-4 shadow-card'>
            <div className='flex items-center gap-3'>
              <span className='grid size-11 shrink-0 place-items-center rounded-button bg-brand/10 text-brand'><UserRound aria-hidden='true' strokeWidth={1.75} /></span>
              <div className='min-w-0'>
                <h2 id='profile-title' className='text-base font-semibold [overflow-wrap:anywhere]'>{profile.fullName}</h2>
                <p className='text-sm text-fg-2'>Thông tin liên hệ</p>
              </div>
            </div>
            <dl className='grid gap-3 rounded-input bg-canvas p-4 text-sm sm:grid-cols-2'>
              <div className='min-w-0'>
                <dt className='text-fg-2'>Mã số</dt>
                <dd className='mt-1 break-all font-semibold'>{user.code}</dd>
              </div>
              <div>
                <dt className='text-fg-2'>Vai trò</dt>
                <dd className='mt-1 font-semibold'>{roleLabels[user.role]}</dd>
              </div>
            </dl>
            <AccountForm mode='profile' initial={profile} submitLabel='Lưu thay đổi' onSave={saveProfile} disabled={Boolean(operation) && operation !== 'profile'} />
            {refreshError && (
              <div className='space-y-2'>
                <p role='alert' className='text-sm text-danger'>{refreshError}</p>
                <Button variant='outline' disabled={Boolean(operation)} onClick={() => run('refresh', reloadProfile)}>Thử đồng bộ lại</Button>
              </div>
            )}
          </section>
          {user.role !== 'ADMIN' && <Affiliation user={user} />}
          <details className='min-w-0 space-y-4 rounded-card border border-line bg-raised p-4 shadow-card'>
            <summary className='min-h-11 cursor-pointer py-2 font-semibold'>
              <LockKeyhole className='mr-2 inline size-5 text-brand' aria-hidden='true' />Đổi mật khẩu
            </summary>
            <p className='rounded-input bg-canvas p-4 text-sm text-fg-2'>Sau khi đổi mật khẩu, bạn sẽ đăng xuất trên tất cả thiết bị và cần đăng nhập lại.</p>
            <AccountForm mode='password' submitLabel='Đổi mật khẩu' onSave={changePassword} disabled={Boolean(operation) && operation !== 'password'} />
          </details>
        </div>
        <div className='min-w-0 lg:col-span-2 2xl:col-span-3'>
          <PrivateProfile userId={user.id} run={run} disabled={Boolean(operation)} />
        </div>
      </div>
    </div>
  );
}
