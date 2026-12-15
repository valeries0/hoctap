import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Popover from '@radix-ui/react-popover';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import api, { errMsg, get } from '../lib/api';
import { cn } from '../lib/cn';
import Button from './ui/Button';

export const NOTIFICATION_REFRESH_MS = 30_000;
const MAX_POPOVER_ITEMS = 6;

const vietnamDateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function notificationsQueryKey(userId) {
  return [userId, 'notifications'];
}

export function formatNotificationTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = Object.fromEntries(
    vietnamDateTimeFormatter
      .formatToParts(date)
      .filter(part => part.type !== 'literal')
      .map(part => [part.type, part.value])
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

export function getNotificationCopy(item) {
  if (item?.announcementId) {
    return { badge: 'Lớp hành chính', summary: 'Cố vấn học tập đã đăng thông báo mới.', action: 'Xem thông báo' };
  }
  if (item?.materialId) {
    return { badge: 'Tài liệu mới', summary: 'Giảng viên đã chia sẻ tài liệu học tập.', action: 'Xem tài liệu' };
  }
  if (item?.feedbackId) {
    return item.type === 'REPLY'
      ? { badge: 'Đã trả lời', summary: 'Đơn vị tiếp nhận đã trả lời phản hồi của bạn.' }
      : { badge: 'Phản hồi mới', summary: 'Đơn vị của bạn nhận được một yêu cầu xử lý.' };
  }
  if (item?.kind === 'REPUBLISHED') {
    return {
      badge: 'Cập nhật kết quả',
      summary: `Kết quả học tập lớp ${item.classCode} đã được cập nhật và công bố lại.`,
    };
  }
  return {
    badge: 'Công bố kết quả',
    summary: `Kết quả học tập lớp ${item.classCode} đã được công bố.`,
  };
}

export function getNotificationTarget(item) {
  if (item?.feedbackId) return '/phan-hoi?id=' + item.feedbackId;
  if (!item?.canOpen) return null;
  if (item.announcementId) return `/lop-hanh-chinh?room=${item.homeroomId}&tab=announcements&id=${item.announcementId}`;
  if (item.materialId) return '/tai-lieu-hoc-tap?id=' + item.materialId;
  if (!item.classId) return null;
  return `/lop-cua-toi/${item.classId}?tab=results`;
}

export function useNotificationsQuery(userId) {
  return useQuery({
    queryKey: notificationsQueryKey(userId),
    queryFn: () => get('/notifications'),
    enabled: Boolean(userId),
    refetchInterval: userId ? NOTIFICATION_REFRESH_MS : false,
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
  });
}

export function useMarkNotificationReadMutation(userId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationId =>
      api.put(`/notifications/${notificationId}/read`).then(res => res.data),
    onSuccess: updated => {
      if (!userId || !updated?.id) return;
      queryClient.setQueryData(notificationsQueryKey(userId), prev => {
        if (!prev || !Array.isArray(prev.items)) return prev;
        let unreadCount = 0;
        const items = prev.items.map(item => {
          const nextItem =
            item.id === updated.id && !item.readAt
              ? { ...item, readAt: updated.readAt }
              : item;
          if (!nextItem.readAt) unreadCount += 1;
          return nextItem;
        });
        return { ...prev, unreadCount, items };
      });
      void queryClient.invalidateQueries({ queryKey: [userId, 'dashboard'] });
    },
  });
}

export default function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const pendingRef = useRef(new Set());

  const notificationsQuery = useNotificationsQuery(user?.id);
  const markReadMutation = useMarkNotificationReadMutation(user?.id);

  if (!user) return null;

  const data = notificationsQuery.data;
  const items = Array.isArray(data?.items) ? data.items : [];
  const unreadCount = Number(data?.unreadCount) || 0;
  const recentItems = items.slice(0, MAX_POPOVER_ITEMS);
  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);
  const buttonLabel = unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo';

  async function markItemRead(item) {
    if (!item || item.readAt || pendingRef.current.has(item.id)) {
      return true;
    }
    pendingRef.current.add(item.id);
    setBusyId(item.id);
    setActionError(null);
    try {
      await markReadMutation.mutateAsync(item.id);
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
      const ok = await markItemRead(item);
      if (!ok) return;
    }
    setOpen(false);
    navigate(target);
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={nextOpen => {
        setOpen(nextOpen);
        if (nextOpen) {
          setActionError(null);
          void notificationsQuery.refetch();
        }
      }}
    >
      <Popover.Trigger asChild>
        <button
          type='button'
          aria-label={buttonLabel}
          className='relative inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-fg-2 transition-colors duration-150 hover:bg-hover hover:text-fg'
        >
          <Bell className='h-5 w-5' strokeWidth={1.75} aria-hidden='true' />
          {unreadCount > 0 ? (
            <span
              aria-hidden='true'
              className='absolute top-1 right-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] leading-none font-bold text-brand-fg tabular-nums'
            >
              {badgeText}
            </span>
          ) : null}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align='end'
          sideOffset={8}
          className='z-50 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-line bg-raised shadow-[var(--shadow-dialog)] focus:outline-none'
        >
          <div className='flex items-center justify-between gap-2 border-b border-line px-4 py-3'>
            <div className='flex items-center gap-2'>
              <h2 className='text-sm font-semibold text-fg'>Thông báo</h2>
              {unreadCount > 0 ? (
                <span className='inline-flex items-center rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-brand-fg tabular-nums'>
                  {unreadCount} chưa đọc
                </span>
              ) : null}
            </div>
            <Link
              to='/thong-bao'
              onClick={() => setOpen(false)}
              className='rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-hover'
            >
              Xem tất cả
            </Link>
          </div>

          {actionError ? (
            <div
              role='alert'
              className='flex items-start gap-2 border-b border-danger/40 bg-canvas px-4 py-2.5 text-xs font-medium text-danger'
            >
              <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
              <span className='min-w-0 flex-1 [overflow-wrap:anywhere]'>{actionError}</span>
            </div>
          ) : null}

          <div className='max-h-[360px] overflow-y-auto'>
            {notificationsQuery.isLoading ? (
              <p role='status' aria-live='polite' className='px-4 py-6 text-center text-sm text-fg-2'>
                Đang tải thông báo…
              </p>
            ) : notificationsQuery.isError ? (
              <div role='alert' className='space-y-3 px-4 py-5 text-center'>
                <p className='text-sm text-danger'>{errMsg(notificationsQuery.error)}</p>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  icon={RefreshCw}
                  onClick={() => notificationsQuery.refetch()}
                >
                  Thử lại
                </Button>
              </div>
            ) : recentItems.length === 0 ? (
              <div className='px-4 py-8 text-center'>
                <p className='text-sm font-medium text-fg'>Chưa có thông báo nào</p>
                <p className='mt-1 text-xs text-fg-2'>
                  Thông tin từ lớp, tài liệu mới, kết quả và phản hồi sẽ xuất hiện tại đây.
                </p>
              </div>
            ) : (
              <ul className='divide-y divide-line'>
                {recentItems.map(item => {
                  const isUnread = !item.readAt;
                  const isBusy = busyId === item.id;
                  const copy = getNotificationCopy(item);
                  const target = getNotificationTarget(item);
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        'space-y-2 px-4 py-3 transition-colors duration-150',
                        isUnread ? 'bg-hover/60' : 'bg-raised'
                      )}
                    >
                      <div className='flex items-start justify-between gap-2'>
                        <div className='flex flex-wrap items-center gap-1.5'>
                          <span className='inline-flex items-center rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-semibold text-fg'>
                            {copy.badge}
                          </span>
                          {isUnread ? (
                            <span className='inline-flex items-center gap-1 text-[11px] font-semibold text-brand'>
                              <span className='h-2 w-2 rounded-full bg-brand' aria-hidden='true' />
                              <span>Chưa đọc</span>
                            </span>
                          ) : null}
                        </div>
                        <span className='shrink-0 text-[11px] text-fg-2 tabular-nums'>
                          {formatNotificationTime(item.createdAt)}
                        </span>
                      </div>

                      <div className='space-y-0.5'>
                        <p className='text-sm font-semibold text-fg [overflow-wrap:anywhere]'>
                          <span className='tabular-nums'>{item.classCode ?? 'Phản hồi'}</span> · {item.title ?? item.className}
                        </p>
                        <p className='text-xs text-fg-2 [overflow-wrap:anywhere]'>{copy.summary}</p>
                      </div>

                      <div className='flex flex-wrap items-center gap-2 pt-0.5'>
                        {target ? (
                          <Button
                            type='button'
                            variant='brand'
                            size='xs'
                            iconRight={ArrowRight}
                            loading={isBusy}
                            disabled={isBusy}
                            onClick={() => void handleOpenResult(item)}
                          >
                            {copy.action ?? (item.feedbackId ? 'Xem phản hồi' : 'Xem kết quả')}
                          </Button>
                        ) : (
                          <span className='inline-flex items-center gap-1 text-xs text-fg-2'>
                            <Lock className='h-3.5 w-3.5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                            <span>Không còn quyền mở lớp này</span>
                          </span>
                        )}
                        {isUnread ? (
                          <Button
                            type='button'
                            variant='outline'
                            size='xs'
                            icon={Check}
                            loading={isBusy}
                            disabled={isBusy}
                            onClick={() => void markItemRead(item)}
                          >
                            Đánh dấu đã đọc
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className='border-t border-line bg-canvas/60 p-2'>
            <Button
              variant='ghost'
              size='sm'
              to='/thong-bao'
              onClick={() => setOpen(false)}
              className='w-full justify-center'
            >
              Xem tất cả thông báo
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
