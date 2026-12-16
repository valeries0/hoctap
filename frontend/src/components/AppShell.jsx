import { useEffect, useId, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Tooltip from '@radix-ui/react-tooltip';
import * as VisuallyHidden from '@radix-ui/react-visually-hidden';
import {
  Bell,
  Wallet,
  ChartNoAxesCombined,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChevronDown,
  FolderKanban,
  Library,
  Network,
  School,
  MessagesSquare,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { cn } from '../lib/cn';
import Button from './ui/Button';
import ClassFilterDialog from './ClassFilterDialog';
import ThemeToggle from './ui/ThemeToggle';

const MAX_SEARCH_LENGTH = 100;

const ROLE_LABELS = {
  STUDENT: 'Sinh viên',
  TEACHER: 'Giảng viên',
  ADMIN: 'Quản trị viên',
};

const SIDEBAR_NAV = {
  STUDENT: [
    { to: '/', label: 'Trang chủ', icon: Home, end: true },
    { to: '/tim-lop', label: 'Tìm lớp', icon: Search },
    { to: '/lop-cua-toi', label: 'Lớp của tôi', icon: BookOpen },
    { to: '/tien-trinh-hoc-tap', label: 'Tiến trình học tập', icon: ChartNoAxesCombined },
    { to: '/tai-chinh', label: 'Tài chính', icon: Wallet },
    { to: '/thoi-khoa-bieu', label: 'Lịch học', icon: Calendar },
    { to: '/lich-thi', label: 'Lịch thi', icon: CalendarCheck },
    { to: '/tai-lieu-hoc-tap', label: 'Tài liệu học tập', icon: Library },
    { to: '/lop-hanh-chinh', label: 'Lớp hành chính', icon: School },
    { to: '/phan-hoi', label: 'Phản hồi', icon: MessagesSquare },
    { to: '/thong-bao', label: 'Thông báo', icon: Bell },
    { to: '/ho-so', label: 'Hồ sơ', icon: User },
  ],
  TEACHER: [
    { to: '/', label: 'Trang chủ', icon: LayoutDashboard, end: true },
    { to: '/giang-day/lop', label: 'Lớp dạy', icon: BookOpen },
    { to: '/thoi-khoa-bieu', label: 'Lịch dạy', icon: Calendar },
    { to: '/lich-thi', label: 'Lịch thi', icon: CalendarCheck },
    { to: '/tai-lieu-hoc-tap', label: 'Tài liệu học tập', icon: Library },
    { to: '/lop-hanh-chinh', label: 'Lớp hành chính', icon: School },
    { to: '/phan-hoi', label: 'Phản hồi', icon: MessagesSquare },
    { to: '/thong-bao', label: 'Thông báo', icon: Bell },
    { to: '/ho-so', label: 'Hồ sơ', icon: User },
  ],
  ADMIN: [
    { to: '/quan-tri', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/quan-tri/to-chuc', label: 'Tổ chức đào tạo', icon: Network },
    { to: '/quan-tri/tai-chinh', label: 'Tài chính', icon: Wallet },
    { to: '/quan-tri/tai-khoan', label: 'Tài khoản', icon: Users },
    { to: '/quan-tri/lop-hoc-phan', label: 'Phân công', icon: FolderKanban },
    { to: '/tai-lieu-hoc-tap', label: 'Tài liệu học tập', icon: Library },
    { to: '/lop-hanh-chinh', label: 'Lớp hành chính', icon: School },
    { to: '/phan-hoi', label: 'Phản hồi', icon: MessagesSquare },
    { to: '/thong-bao', label: 'Thông báo', icon: Bell },
    { to: '/ho-so', label: 'Hồ sơ', icon: User },
  ],
};

const BOTTOM_NAV = {
  STUDENT: [
    { to: '/', label: 'Trang chủ', icon: Home, end: true },
    { to: '/tim-lop', label: 'Tìm lớp', icon: Search },
    { to: '/thoi-khoa-bieu', label: 'Lịch học', icon: Calendar },
    { to: '/ho-so', label: 'Hồ sơ', icon: User },
  ],
  TEACHER: [
    { to: '/', label: 'Trang chủ', icon: LayoutDashboard, end: true },
    { to: '/giang-day/lop', label: 'Lớp dạy', icon: BookOpen },
    { to: '/thoi-khoa-bieu', label: 'Lịch dạy', icon: Calendar },
    { to: '/ho-so', label: 'Hồ sơ', icon: User },
  ],
  ADMIN: [
    { to: '/quan-tri', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/quan-tri/tai-khoan', label: 'Tài khoản', icon: Users },
    { to: '/quan-tri/lop-hoc-phan', label: 'Phân công', icon: FolderKanban },
    { to: '/ho-so', label: 'Hồ sơ', icon: User },
  ],
};

const SEARCHABLE_PATHS = new Set([
  '/tim-lop',
  '/giang-day/lop',
  '/quan-tri/lop-hoc-phan',
  '/quan-tri/tai-khoan',
]);

function getHomePath(role) {
  return role === 'ADMIN' ? '/quan-tri' : '/';
}

function getSearchConfig(role, pathname) {
  if (role === 'TEACHER') {
    return {
      targetPath: '/giang-day/lop',
      placeholder: 'Tìm lớp giảng dạy theo mã hoặc tên…',
      label: 'Tìm lớp giảng dạy',
    };
  }
  if (role === 'ADMIN') {
    if (pathname.startsWith('/quan-tri/tai-khoan')) {
      return {
        targetPath: '/quan-tri/tai-khoan',
        placeholder: 'Tìm tài khoản theo mã, tên hoặc email…',
        label: 'Tìm tài khoản',
      };
    }
    return {
      targetPath: '/quan-tri/lop-hoc-phan',
      placeholder: 'Tìm lớp học phần theo mã hoặc tên…',
      label: 'Tìm lớp học phần',
    };
  }
  return {
    targetPath: '/tim-lop',
    placeholder: 'Tìm lớp học phần theo mã hoặc tên…',
    label: 'Tìm lớp học phần',
  };
}

function getPageTitle(pathname, role) {
  if (pathname === '/') return 'Trang chủ';
  if (pathname === '/tien-trinh-hoc-tap') return 'Tiến trình học tập';
  if (pathname === '/tai-chinh/cong-no') return 'Công nợ';
  if (pathname === '/tai-chinh/lich-su') return 'Lịch sử giao dịch';
  if (pathname === '/quan-tri/tai-chinh') return 'Tài chính';
  if (pathname === '/tim-lop') return 'Tìm lớp';
  if (pathname === '/lop-cua-toi') return 'Lớp của tôi';
  if (pathname.startsWith('/lop-cua-toi/')) return 'Chi tiết lớp học phần';
  if (pathname === '/lich-thi') return 'Lịch thi';
  if (pathname === '/thoi-khoa-bieu') return role === 'TEACHER' ? 'Lịch dạy' : 'Lịch học';
  if (pathname === '/giang-day/lop') return 'Lớp dạy';
  if (pathname.startsWith('/giang-day/lop/')) return 'Quản lý lớp học phần';
  if (pathname === '/quan-tri') return 'Tổng quan quản trị';
  if (pathname === '/quan-tri/tai-khoan') return 'Tài khoản';
  if (pathname === '/quan-tri/lop-hoc-phan') return 'Phân công';
  if (pathname === '/quan-tri/to-chuc') return 'Tổ chức đào tạo';
  if (pathname === '/tai-lieu-hoc-tap') return 'Tài liệu học tập';
  if (pathname === '/lop-hanh-chinh') return 'Lớp hành chính';
  if (pathname === '/phan-hoi') return 'Phản hồi';
  if (pathname === '/thong-bao') return 'Thông báo';
  if (pathname === '/ho-so') return 'Hồ sơ';
  return 'hoctap';
}

function getInitials(fullName) {
  if (!fullName) return 'HT';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function SidebarNavItem({ item, collapsed, onNavigate }) {
  const Icon = item.icon;
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          'group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-150',
          collapsed && 'justify-center px-0',
          isActive
            ? 'bg-hover text-fg font-semibold'
            : 'text-fg-2 hover:bg-hover hover:text-fg'
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={cn('h-5 w-5 shrink-0', isActive ? 'text-brand' : 'text-fg-2 group-hover:text-fg')}
            strokeWidth={1.75}
            aria-hidden='true'
          />
          {!collapsed ? <span className='truncate'>{item.label}</span> : null}
        </>
      )}
    </NavLink>
  );

  if (!collapsed) return link;

  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{link}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side='right'
          sideOffset={10}
          className='z-50 rounded-lg border border-line bg-inv px-3 py-1.5 text-xs font-medium text-inv-fg shadow-[var(--shadow-card)]'
        >
          {item.label}
          <Tooltip.Arrow className='fill-inv' />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export default function AppShell({ children, bell = null, title }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const searchId = useId();
  const searchErrorId = useId();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchValue, setSearchValue] = useState(() => {
    const q = new URLSearchParams(location.search).get('q');
    return q || '';
  });
  const [searchError, setSearchError] = useState('');

  const role = user?.role || 'STUDENT';
  const navItems = SIDEBAR_NAV[role] || SIDEBAR_NAV.STUDENT;
  const bottomItems = BOTTOM_NAV[role] || BOTTOM_NAV.STUDENT;
  const homePath = getHomePath(role);
  const searchConfig = getSearchConfig(role, location.pathname);
  const pageTitle = title || getPageTitle(location.pathname, role);
  const roleLabel = ROLE_LABELS[role] || role;
  const initials = getInitials(user?.fullName);

  useEffect(() => {
    if (SEARCHABLE_PATHS.has(location.pathname)) {
      const q = new URLSearchParams(location.search).get('q') || '';
      setSearchValue(q);
      setSearchError('');
    }
  }, [location.pathname, location.search]);

  function handleSearchChange(event) {
    const next = event.target.value;
    setSearchValue(next);
    if (searchError && next.trim().length <= MAX_SEARCH_LENGTH) {
      setSearchError('');
    }
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    const trimmed = searchValue.trim();
    if (trimmed.length > MAX_SEARCH_LENGTH) {
      setSearchError(`Từ khóa tìm kiếm tối đa ${MAX_SEARCH_LENGTH} ký tự.`);
      return;
    }
    setSearchError('');

    const nextParams = location.pathname === searchConfig.targetPath
      ? new URLSearchParams(location.search)
      : new URLSearchParams();

    if (trimmed) {
      nextParams.set('q', trimmed);
    } else {
      nextParams.delete('q');
    }

    const query = nextParams.toString();
    navigate(query ? `${searchConfig.targetPath}?${query}` : searchConfig.targetPath);
  }

  function handleLogout() {
    setDrawerOpen(false);
    void logout();
  }

  return (
    <Tooltip.Provider delayDuration={200}>
      <div className='min-h-screen bg-canvas text-fg'>
        <a
          href='#main-content'
          className='sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-brand-fg'
        >
          Bỏ qua điều hướng
        </a>

        <header className='sticky top-0 z-30 h-16 border-b border-line bg-raised'>
          <div className='flex h-full items-center justify-between gap-2 px-4 md:gap-4'>
            <div className='flex min-w-0 items-center gap-2 md:gap-3'>
              <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
                <Dialog.Trigger asChild>
                  <Button
                    variant='ghost'
                    size='icon'
                    icon={Menu}
                    className='lg:hidden'
                    aria-label='Mở menu điều hướng'
                  />
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className='fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]' />
                  <Dialog.Content
                    className='fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r border-line bg-raised shadow-[var(--shadow-dialog)] focus:outline-none'
                  >
                    <div className='flex h-16 items-center justify-between border-b border-line px-4'>
                      <Dialog.Title asChild>
                        <Link
                          to={homePath}
                          onClick={() => setDrawerOpen(false)}
                          className='flex items-center gap-2.5 rounded-lg text-base font-bold tracking-tight text-fg'
                        >
                          <span className='flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-brand-fg'>
                            <GraduationCap className='h-5 w-5' strokeWidth={1.75} aria-hidden='true' />
                          </span>
                          <span>hoctap</span>
                        </Link>
                      </Dialog.Title>
                      <VisuallyHidden.Root>
                        <Dialog.Description>Danh sách mục điều hướng theo vai trò tài khoản</Dialog.Description>
                      </VisuallyHidden.Root>
                      <Dialog.Close asChild>
                        <Button variant='ghost' size='icon' icon={X} aria-label='Đóng menu điều hướng' />
                      </Dialog.Close>
                    </div>

                    <nav aria-label='Điều hướng chính' className='flex-1 space-y-1 overflow-y-auto p-3'>
                      {navItems.map(item => (
                        <SidebarNavItem
                          key={item.to}
                          item={item}
                          collapsed={false}
                          onNavigate={() => setDrawerOpen(false)}
                        />
                      ))}
                    </nav>

                    {user ? (
                      <div className='border-t border-line p-3'>
                        <div className='mb-2 rounded-xl bg-canvas px-3 py-2.5'>
                          <p className='truncate text-sm font-semibold text-fg'>{user.fullName}</p>
                          <p className='truncate text-xs text-fg-2 tabular-nums'>
                            {user.code} · {roleLabel}
                          </p>
                        </div>
                        <Button
                          variant='ghost'
                          size='md'
                          icon={LogOut}
                          onClick={handleLogout}
                          className='w-full justify-start text-danger hover:text-danger'
                        >
                          Đăng xuất
                        </Button>
                      </div>
                    ) : null}
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>

              <Link
                to={homePath}
                className='hidden items-center gap-2.5 rounded-lg py-1 pr-1 text-base font-bold tracking-tight text-fg md:inline-flex'
              >
                <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-fg'>
                  <GraduationCap className='h-5 w-5' strokeWidth={1.75} aria-hidden='true' />
                </span>
                <span>hoctap</span>
              </Link>

              <span className='truncate text-base font-semibold text-fg md:hidden'>
                {pageTitle}
              </span>
            </div>

            <div className='flex min-w-0 items-center gap-2 max-md:ml-auto max-md:shrink-0 md:max-w-lg md:flex-1'>
              <form
                role='search'
                onSubmit={handleSearchSubmit}
                className='hidden min-w-0 flex-1 items-center md:flex'
              >
                <label htmlFor={searchId} className='sr-only'>
                  {searchConfig.label}
                </label>
                <div className='relative flex w-full items-center'>
                  <Search
                    className='pointer-events-none absolute left-3 h-5 w-5 text-fg-2'
                    strokeWidth={1.75}
                    aria-hidden='true'
                  />
                  <input
                    id={searchId}
                    type='search'
                    maxLength={MAX_SEARCH_LENGTH}
                    value={searchValue}
                    onChange={handleSearchChange}
                    placeholder={searchConfig.placeholder}
                    aria-invalid={searchError ? 'true' : undefined}
                    aria-describedby={searchError ? searchErrorId : undefined}
                    className='h-11 w-full rounded-input border border-line-2 bg-canvas py-2 pr-3 pl-10 text-sm text-fg placeholder:text-fg-2 focus:border-brand'
                  />
                  {searchError ? (
                    <p
                      id={searchErrorId}
                      role='alert'
                      className='absolute top-full right-0 left-0 z-40 mt-1 rounded-lg border border-danger/40 bg-raised px-3 py-1.5 text-xs font-medium text-danger shadow-[var(--shadow-card)]'
                    >
                      {searchError}
                    </p>
                  ) : null}
                </div>
              </form>
              {searchConfig.targetPath !== '/quan-tri/tai-khoan' && (
                <ClassFilterDialog userId={user?.id} targetPath={searchConfig.targetPath} searchValue={searchValue} />
              )}
            </div>

            <div className='flex shrink-0 items-center gap-1 md:gap-2'>
              {bell ? <div className='flex items-center'>{bell}</div> : null}
              <ThemeToggle />

              {user ? (
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type='button'
                      aria-label='Menu tài khoản'
                      className='hidden min-h-11 items-center gap-2.5 rounded-xl border border-line bg-canvas px-2.5 py-1.5 text-left transition-colors duration-150 hover:bg-hover md:inline-flex'
                    >
                      <span
                        className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-xs font-semibold text-brand-fg'
                        aria-hidden='true'
                      >
                        {initials}
                      </span>
                      <span className='hidden min-w-0 max-w-[150px] flex-col xl:flex'>
                        <span className='truncate text-sm leading-tight font-semibold text-fg'>
                          {user.fullName}
                        </span>
                        <span className='truncate text-xs leading-tight text-fg-2'>
                          {roleLabel}
                        </span>
                      </span>
                      <ChevronDown className='h-4 w-4 shrink-0 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align='end'
                      sideOffset={8}
                      className='z-50 w-64 rounded-card border border-line bg-raised p-1.5 shadow-[var(--shadow-dialog)]'
                    >
                      <div className='border-b border-line px-3 py-2.5'>
                        <p className='truncate text-sm font-semibold text-fg'>{user.fullName}</p>
                        <p className='mt-0.5 truncate text-xs text-fg-2 tabular-nums'>
                          {user.code} · {roleLabel}
                        </p>
                      </div>
                      <div className='py-1'>
                        <DropdownMenu.Item asChild>
                          <Link
                            to='/ho-so'
                            className='flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-fg outline-none hover:bg-hover focus:bg-hover'
                          >
                            <User className='h-5 w-5 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
                            <span>Hồ sơ cá nhân</span>
                          </Link>
                        </DropdownMenu.Item>
                        <DropdownMenu.Item asChild>
                          <Link
                            to='/thong-bao'
                            className='flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-fg outline-none hover:bg-hover focus:bg-hover'
                          >
                            <Bell className='h-5 w-5 text-fg-2' strokeWidth={1.75} aria-hidden='true' />
                            <span>Thông báo</span>
                          </Link>
                        </DropdownMenu.Item>
                      </div>
                      <DropdownMenu.Separator className='my-1 h-px bg-line' />
                      <DropdownMenu.Item
                        onSelect={handleLogout}
                        className='flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-danger outline-none hover:bg-hover focus:bg-hover'
                      >
                        <LogOut className='h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                        <span>Đăng xuất</span>
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              ) : null}
            </div>
          </div>
        </header>

        <div className='flex w-full min-h-[calc(100vh-4rem)]'>
          <aside
            aria-label='Thanh điều hướng'
            className={cn(
              'sticky top-16 hidden h-[calc(100dvh-4rem)] shrink-0 flex-col overflow-y-auto border-r border-line bg-raised transition-[width] duration-150 lg:flex',
              collapsed ? 'w-[72px]' : 'w-60'
            )}
          >
            <nav aria-label='Điều hướng chính' className='flex-1 space-y-1 p-3'>
              {navItems.map(item => (
                <SidebarNavItem key={item.to} item={item} collapsed={collapsed} />
              ))}
            </nav>
            <div className='border-t border-line p-3'>
              <Button
                variant='ghost'
                size={collapsed ? 'icon' : 'md'}
                icon={collapsed ? PanelLeftOpen : PanelLeftClose}
                onClick={() => setCollapsed(prev => !prev)}
                aria-expanded={!collapsed}
                aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                className={cn(!collapsed && 'w-full justify-start')}
              >
                {!collapsed ? 'Thu gọn' : null}
              </Button>
            </div>
          </aside>

          <main
            id='main-content'
            tabIndex={-1}
            className='min-w-0 flex-1 px-4 py-4 pb-24 focus:outline-none md:pb-8'
          >
            {children}
          </main>
        </div>

        <nav
          aria-label='Điều hướng nhanh'
          className='fixed inset-x-0 bottom-0 z-30 border-t border-line bg-raised pb-[env(safe-area-inset-bottom)] md:hidden'
        >
          <ul className='grid grid-cols-4'>
            {bottomItems.map(item => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1.5 text-xs font-medium transition-colors duration-150',
                        isActive ? 'text-brand font-semibold' : 'text-fg-2 hover:text-fg'
                      )
                    }
                  >
                    <Icon className='h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                    <span className='max-w-full truncate'>{item.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </Tooltip.Provider>
  );
}
