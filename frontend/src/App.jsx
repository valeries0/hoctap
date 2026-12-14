import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { ArrowLeft, Clock, FileQuestion } from 'lucide-react';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import RequireRole, { getHomePath } from './auth/RequireRole';
import AppShell from './components/AppShell';
import Button from './components/ui/Button';
import AuthPage from './pages/AuthPage';
import ProfilePage from './pages/ProfilePage';
import ClassesPage from './pages/ClassesPage';
import ClassPage from './pages/ClassPage';
import UsersPage from './pages/UsersPage';
import AssignmentsPage from './pages/AssignmentsPage';

function ProtectedLayout() {
  return (
    <RequireRole>
      <AppShell>
        <Outlet />
      </AppShell>
    </RequireRole>
  );
}

function HomeRoute() {
  const { user } = useAuth();
  if (user?.role === 'ADMIN') {
    return <Navigate to='/quan-tri' replace />;
  }
  if (user?.role === 'TEACHER') {
    return <ClassesPage key='home-teaching' mode='teaching' />;
  }
  return <ClassesPage key='home-mine' mode='mine' />;
}

function PendingScreen({ title, description }) {
  const { user } = useAuth();
  const homePath = getHomePath(user?.role);

  return (
    <section
      aria-labelledby='pending-title'
      className='mx-auto my-8 max-w-lg rounded-[16px] border border-line bg-raised p-6 shadow-[var(--shadow-card)] sm:p-8'
    >
      <div className='flex items-start gap-3'>
        <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-brand'>
          <Clock className='h-5 w-5' strokeWidth={1.75} aria-hidden='true' />
        </span>
        <div className='min-w-0 space-y-2'>
          <h1 id='pending-title' className='text-xl font-semibold text-fg'>
            {title}
          </h1>
          <p className='text-sm text-fg-2'>{description}</p>
        </div>
      </div>
      <div className='mt-6'>
        <Button variant='brand' to={homePath} icon={ArrowLeft}>
          Quay về trang chính
        </Button>
      </div>
    </section>
  );
}

function NotFoundScreen() {
  const { user } = useAuth();
  const homePath = getHomePath(user?.role);

  return (
    <section
      aria-labelledby='not-found-title'
      className='mx-auto my-8 max-w-lg rounded-[16px] border border-line bg-raised p-6 shadow-[var(--shadow-card)] sm:p-8'
    >
      <div className='flex items-start gap-3'>
        <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-fg-2'>
          <FileQuestion className='h-5 w-5' strokeWidth={1.75} aria-hidden='true' />
        </span>
        <div className='min-w-0 space-y-2'>
          <h1 id='not-found-title' className='text-xl font-semibold text-fg'>
            Không tìm thấy trang
          </h1>
          <p className='text-sm text-fg-2'>
            Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển.
          </p>
        </div>
      </div>
      <div className='mt-6'>
        <Button variant='brand' to={homePath} icon={ArrowLeft}>
          Quay về trang chính
        </Button>
      </div>
    </section>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path='/dang-nhap' element={<AuthPage mode='login' />} />
        <Route path='/dang-ky' element={<AuthPage mode='register' />} />

        <Route element={<ProtectedLayout />}>
          <Route index element={<HomeRoute />} />
          <Route path='/ho-so' element={<ProfilePage />} />
          <Route
            path='/thong-bao'
            element={
              <PendingScreen
                title='Thông báo'
                description='Màn hình thông báo kết quả học tập đang được hoàn thiện ở đợt tiếp theo.'
              />
            }
          />

          <Route element={<RequireRole roles={['STUDENT']} />}>
            <Route path='/tim-lop' element={<ClassesPage key='search' mode='search' />} />
            <Route path='/lop-cua-toi' element={<ClassesPage key='mine' mode='mine' />} />
            <Route path='/lop-cua-toi/:classId' element={<ClassPage />} />
          </Route>

          <Route element={<RequireRole roles={['STUDENT', 'TEACHER']} />}>
            <Route
              path='/thoi-khoa-bieu'
              element={
                <PendingScreen
                  title='Thời khóa biểu'
                  description='Lịch học và lịch giảng dạy theo tuần đang được hoàn thiện ở đợt tiếp theo.'
                />
              }
            />
          </Route>

          <Route element={<RequireRole roles={['TEACHER']} />}>
            <Route path='/giang-day/lop' element={<ClassesPage key='teaching' mode='teaching' />} />
            <Route path='/giang-day/lop/:classId' element={<ClassPage />} />
          </Route>

          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path='/quan-tri' element={<UsersPage />} />
            <Route path='/quan-tri/tai-khoan' element={<UsersPage />} />
            <Route path='/quan-tri/lop-hoc-phan' element={<AssignmentsPage />} />
          </Route>

          <Route path='*' element={<NotFoundScreen />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
