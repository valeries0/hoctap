import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from './AuthProvider';
import Button from '../components/ui/Button';

const ROLE_LABELS = {
  STUDENT: 'Sinh viên',
  TEACHER: 'Giảng viên',
  ADMIN: 'Quản trị viên',
};

export function getHomePath(role) {
  return role === 'ADMIN' ? '/quan-tri' : '/';
}

function getHomeLabel(role) {
  if (role === 'ADMIN') return 'Về trang quản trị';
  if (role === 'TEACHER') return 'Về lớp giảng dạy';
  return 'Về trang chủ';
}

export function RequireRole({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <p className='p-6 text-center text-sm text-fg-2' role='status' aria-live='polite'>
        Đang kiểm tra phiên đăng nhập…
      </p>
    );
  }

  if (!user) {
    return <Navigate to='/dang-nhap' replace state={{ from: location }} />;
  }

  if (Array.isArray(roles) && roles.length > 0 && !roles.includes(user.role)) {
    const homePath = getHomePath(user.role);
    const homeLabel = getHomeLabel(user.role);
    const roleLabel = ROLE_LABELS[user.role] || user.role;

    return (
      <section
        role='alert'
        aria-labelledby='forbidden-title'
        className='mx-auto my-8 max-w-lg rounded-[16px] border border-line bg-raised p-6 shadow-[var(--shadow-card)] sm:p-8'
      >
        <div className='flex items-start gap-3'>
          <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-danger/40 bg-canvas text-danger'>
            <ShieldAlert className='h-5 w-5' strokeWidth={1.75} aria-hidden='true' />
          </span>
          <div className='min-w-0 space-y-2'>
            <h1 id='forbidden-title' className='text-xl font-semibold text-fg'>
              Không có quyền truy cập
            </h1>
            <p className='text-sm text-fg-2'>
              Tài khoản với vai trò <strong className='font-semibold text-fg'>{roleLabel}</strong> không được phép truy cập trang này.
            </p>
          </div>
        </div>
        <div className='mt-6 flex flex-wrap gap-3'>
          <Button variant='brand' to={homePath} icon={ArrowLeft}>
            {homeLabel}
          </Button>
          <Button variant='outline' to='/ho-so'>
            Hồ sơ cá nhân
          </Button>
        </div>
      </section>
    );
  }

  return children ?? <Outlet />;
}

export default RequireRole;
