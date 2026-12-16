import { Suspense, lazy } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { ArrowLeft, FileQuestion } from 'lucide-react';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import RequireRole, { getHomePath } from './auth/RequireRole';
import AppShell from './components/AppShell';
import NotificationBell from './components/NotificationBell';
import Button from './components/ui/Button';
import Feedback from './components/ui/Feedback';
import AuthPage from './pages/AuthPage';

import { ResetPage } from './pages/ResetPage.jsx';
const FinancePage = lazy(() => import('./pages/FinancePage'));
const ProgressPage = lazy(() => import('./pages/ProgressPage'));
const ScanPage = lazy(() => import('./pages/ScanPage'));
const OrganizationPage = lazy(() => import('./pages/OrganizationPage'));
const LearningPanel = lazy(() => import('./components/LearningPanel'));
const HomeroomPage = lazy(() => import('./pages/HomeroomPage'));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'));
const StudentHome = lazy(() => import('./pages/StudentHome'));
const Dashboard = lazy(() => import('./components/Dashboard'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ClassesPage = lazy(() => import('./pages/ClassesPage'));
const ClassPage = lazy(() => import('./pages/ClassPage'));
const ExamsPage = lazy(() => import('./pages/ExamsPage'));
const TimetablePage = lazy(() => import('./pages/TimetablePage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const AssignmentsPage = lazy(() => import('./pages/AssignmentsPage'));

function RouteFallback() {
  return (
    <div className='mx-auto w-full max-w-6xl py-4'>
      <Feedback loading loadingText='Đang tải trang…' />
    </div>
  );
}

function ProtectedLayout() {
  return (
    <RequireRole>
      <AppShell bell={<NotificationBell />}>
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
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
    return <Dashboard role='TEACHER' />;
  }
  if (user?.role === 'STUDENT') {
    return <StudentHome />;
  }
  return <Navigate to='/dang-nhap' replace />;
}

function NotFoundScreen() {
  const { user } = useAuth();
  const homePath = getHomePath(user?.role);

  return (
    <section
      aria-labelledby='not-found-title'
      className='mx-auto my-8 max-w-lg rounded-card border border-line bg-raised p-6 shadow-[var(--shadow-card)] sm:p-8'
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
        <Route path='/dat-lai-mat-khau' element={<ResetPage />} />

        <Route element={<ProtectedLayout />}>
          <Route index element={<HomeRoute />} />
          <Route path='/lop-hanh-chinh' element={<HomeroomPage />} />
          <Route path='/tai-lieu-hoc-tap' element={<LearningPanel />} />
          <Route path='/phan-hoi' element={<FeedbackPage />} />
          <Route path='/ho-so' element={<ProfilePage />} />
          <Route path='/thong-bao' element={<NotificationsPage />} />

          <Route element={<RequireRole roles={['STUDENT']} />}>
            <Route path='/diem-danh' element={<ScanPage />} />
            <Route path='/tien-trinh-hoc-tap' element={<ProgressPage />} />
            <Route path='/tai-chinh' element={<Navigate to='/tai-chinh/cong-no' replace />} />
            <Route path='/tai-chinh/cong-no' element={<FinancePage />} />
            <Route path='/tai-chinh/lich-su' element={<FinancePage history />} />
            <Route path='/tim-lop' element={<ClassesPage key='search' mode='search' />} />
            <Route path='/lop-cua-toi' element={<ClassesPage key='mine' mode='mine' />} />
            <Route path='/lop-cua-toi/:classId' element={<ClassPage />} />
          </Route>

          <Route element={<RequireRole roles={['STUDENT', 'TEACHER']} />}>
            <Route path='/thoi-khoa-bieu' element={<TimetablePage />} />
            <Route path='/lich-thi' element={<ExamsPage />} />
          </Route>

          <Route element={<RequireRole roles={['TEACHER']} />}>
            <Route path='/giang-day/lop' element={<ClassesPage key='teaching' mode='teaching' />} />
            <Route path='/giang-day/lop/:classId' element={<ClassPage />} />
          </Route>

          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path='/quan-tri' element={<Dashboard role='ADMIN' />} />
            <Route path='/quan-tri/tai-chinh' element={<FinancePage admin />} />
            <Route path='/quan-tri/to-chuc' element={<OrganizationPage />} />
            <Route path='/quan-tri/tai-khoan' element={<UsersPage />} />
            <Route path='/quan-tri/lop-hoc-phan' element={<AssignmentsPage />} />
          </Route>

          <Route path='*' element={<NotFoundScreen />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
