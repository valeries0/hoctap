import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import {
  formatNotificationTime,
  getNotificationCopy,
  getNotificationTarget,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '../components/NotificationBell';
import Button from '../components/ui/Button';
import Feedback from '../components/ui/Feedback';
import { errMsg } from '../lib/api';
import { cn } from '../lib/cn';

export default function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const pendingRef = useRef(new Set());

  const notificationsQuery = useNotificationsQuery(user?.id);
  const markReadMutation = useMarkNotificationReadMutation(user?.id);

  const data = notificationsQuery.data;
  const items = Array.isArray(data?.items) ? data.items : [];
  const unreadCount = Number(data?.unreadCount) || 0;
  const visibleItems = filter === 'unread' ? items.filter(item => !item.readAt) : items;

  async function markItemRead(item, { announce = true } = {}) {
    if (!item || item.readAt || pendingRef.current.has(item.id)) {
      return true;
    }
    pendingRef.current.add(item.id);
    setBusyId(item.id);
    setActionError(null);
    if (announce) setNotice(null);
    try {
      await markReadMutation.mutateAsync(item.id);
      if (announce) {
        setNotice(item.feedbackId ? 'Đã đánh dấu đã đọc phản hồi.' : `Đã đánh dấu đã đọc thông báo lớp ${item.classCode}.`);
      }
      return true;
    } catch (error) {
      setActionError(errMsg(error));
      return false;
    } finally {
      pendingRef.current.delete(item.id);
      setBusyId(prev => (prev === item.id ? null : prev));
    }
  }

  async function handleOpenResult(item) {
    const target = getNotificationTarget(item);
    if (!target) return;
    if (!item.readAt) {
      const ok = await markItemRead(item, { announce: false });
      if (!ok) return;
    }
    navigate(target);
  }

  return (
    <div className='w-full space-y-panel'>
      <header className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div className='space-y-1'>
          <h1 className='text-fg'>Thông báo</h1>
          <p className='text-sm text-fg-2 tabular-nums'>
            {items.length === 0
              ? 'Chưa có thông báo nào.'
              : unreadCount > 0
                ? `Bạn có ${unreadCount} thông báo chưa đọc trên tổng số ${items.length} thông báo.`
                : `Tất cả ${items.length} thông báo đã được đọc.`}
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <Button
            type='button'
            variant='outline'
            size='md'
            icon={RefreshCw}
            loading={notificationsQuery.isFetching && !notificationsQuery.isLoading}
            onClick={() => {
              setActionError(null);
              void notificationsQuery.refetch();
            }}
          >
            Làm mới
          </Button>
        </div>
      </header>

      {items.length > 0 ? (
        <div role='group' aria-label='Lọc thông báo' className='flex flex-wrap items-center gap-2'>
          <Button
            type='button'
            variant={filter === 'all' ? 'brand' : 'outline'}
            size='sm'
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            Tất cả ({items.length})
          </Button>
          <Button
            type='button'
            variant={filter === 'unread' ? 'brand' : 'outline'}
            size='sm'
            aria-pressed={filter === 'unread'}
            onClick={() => setFilter('unread')}
          >
            Chưa đọc ({unreadCount})
          </Button>
        </div>
      ) : null}

      <div aria-live='polite' className='empty:hidden'>
        {notice ? (
          <div className='flex items-start gap-2 rounded-card border border-success/40 bg-raised px-4 py-3 text-sm font-medium text-success shadow-[var(--shadow-card)]'>
            <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
            <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{notice}</span>
          </div>
        ) : null}
      </div>

      {actionError ? (
        <div
          role='alert'
          className='flex items-start gap-2 rounded-card border border-danger/50 bg-raised px-4 py-3 text-sm font-medium text-danger shadow-[var(--shadow-card)]'
        >
          <AlertCircle className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
          <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{actionError}</span>
        </div>
      ) : null}

      <Feedback
        loading={notificationsQuery.isLoading}
        loadingText='Đang tải danh sách thông báo…'
        error={notificationsQuery.error}
        onRetry={() => notificationsQuery.refetch()}
      >
        {items.length === 0 ? (
          <Feedback
            empty={{
              title: 'Chưa có thông báo nào',
              description:
                'Thông tin từ lớp, tài liệu mới, kết quả và phản hồi sẽ xuất hiện tại đây.',
            }}
          />
        ) : visibleItems.length === 0 ? (
          <Feedback
            empty={{
              title: 'Không có thông báo chưa đọc',
              description: 'Bạn đã đọc hết tất cả thông báo hiện có.',
              action: (
                <Button type='button' variant='outline' size='sm' onClick={() => setFilter('all')}>
                  Xem tất cả thông báo
                </Button>
              ),
            }}
          />
        ) : (
          <ul className='grid gap-panel xl:grid-cols-2'>
            {visibleItems.map(item => {
              const isUnread = !item.readAt;
              const isBusy = busyId === item.id;
              const copy = getNotificationCopy(item);
              const target = getNotificationTarget(item);

              return (
                <li
                  key={item.id}
                  className={cn(
                    'min-w-0 rounded-card border bg-raised p-4 shadow-card transition-colors duration-150',
                    isUnread ? 'border-brand/50' : 'border-line'
                  )}
                >
                  <div className='flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'>
                    <div className='min-w-0 flex-1 space-y-2'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <span className='inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-0.5 text-xs font-semibold text-fg'>
                          <Bell className='h-3.5 w-3.5 shrink-0 text-brand' strokeWidth={1.75} aria-hidden='true' />
                          <span>{copy.badge}</span>
                        </span>
                        <span className='inline-flex items-center rounded-lg border border-line bg-canvas px-2.5 py-0.5 text-xs font-semibold text-fg tabular-nums'>
                          {item.classCode ?? 'Phản hồi'}
                        </span>
                        {isUnread ? (
                          <span className='inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-brand-fg'>
                            Chưa đọc
                          </span>
                        ) : (
                          <span className='inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs font-medium text-fg-2'>
                            <Check className='h-3.5 w-3.5 shrink-0' strokeWidth={2} aria-hidden='true' />
                            <span>Đã đọc</span>
                          </span>
                        )}
                      </div>

                      <div className='space-y-1'>
                        <h2 className='text-base font-semibold text-fg [overflow-wrap:anywhere]'>{item.title ?? item.className}</h2>
                        <p className='text-sm text-fg-2 [overflow-wrap:anywhere]'>{copy.summary}</p>
                      </div>

                      <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] leading-[18px] text-fg-2 tabular-nums'>
                        <span>Gửi lúc {formatNotificationTime(item.createdAt)}</span>
                        {item.readAt ? <span>Đã đọc lúc {formatNotificationTime(item.readAt)}</span> : null}
                      </div>
                    </div>

                    <div className='flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end'>
                      {target ? (
                        <Button
                          type='button'
                          variant='brand'
                          size='sm'
                          iconRight={ArrowRight}
                          loading={isBusy}
                          disabled={isBusy}
                          onClick={() => void handleOpenResult(item)}
                        >
                          {copy.action ?? (item.feedbackId ? 'Xem phản hồi' : 'Xem kết quả')}
                        </Button>
                      ) : (
                        <span className='inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-2 text-xs font-medium text-fg-2'>
                          <Lock className='h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                          <span>Không còn quyền mở lớp này</span>
                        </span>
                      )}

                      {isUnread ? (
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          icon={Check}
                          loading={isBusy}
                          disabled={isBusy}
                          onClick={() => void markItemRead(item)}
                        >
                          Đánh dấu đã đọc
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Feedback>
    </div>
  );
}
