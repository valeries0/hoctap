import { cloneElement, isValidElement, useId } from 'react';
import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { errMsg } from '../../lib/api';
import { cn } from '../../lib/cn';
import Button from './Button';

const INVALID_FIELD_SELECTOR = [
  'input:not([type="hidden"]):not(:disabled)[aria-invalid="true"]',
  'input:not([type="hidden"]):not(:disabled):invalid',
  'select:not(:disabled)[aria-invalid="true"]',
  'select:not(:disabled):invalid',
  'textarea:not(:disabled)[aria-invalid="true"]',
  'textarea:not(:disabled):invalid',
].join(', ');

function resolveError(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error.response?.data?.message) return errMsg(error);
  if (error.isAxiosError || error.request) return errMsg(error);
  if (typeof error.message === 'string' && error.message.trim()) return error.message;
  return errMsg(error);
}

function isVisibleField(el) {
  if (!el || typeof el.focus !== 'function') return false;
  if (el.disabled || el.hidden || el.closest('[hidden], [inert]')) return false;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  if (typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0 && el.getClientRects?.().length === 0) {
      return false;
    }
  }
  return true;
}

function didReceiveFocus(el) {
  const rootNode = typeof el.getRootNode === 'function' ? el.getRootNode() : null;
  if (rootNode && 'activeElement' in rootNode) {
    return rootNode.activeElement === el;
  }
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  return Boolean(doc && doc.activeElement === el);
}

export function focusFirstInvalid(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return null;
  const candidates = root.querySelectorAll(INVALID_FIELD_SELECTOR);
  for (const el of candidates) {
    if (!isVisibleField(el)) continue;
    el.focus();
    if (didReceiveFocus(el)) {
      return el;
    }
  }
  return null;
}

export function FormField({ id, htmlFor, label, required = false, hint, error, className, children }) {
  const generatedId = useId();
  const validChild = isValidElement(children);
  const childId = validChild ? children.props?.id : undefined;
  const fieldId = childId || htmlFor || id || generatedId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const existingDescribedBy = validChild ? children.props?.['aria-describedby'] : undefined;
  const describedByTokens = [
    ...(existingDescribedBy ? String(existingDescribedBy).trim().split(/\s+/) : []),
    hintId,
    errorId,
  ].filter(Boolean);
  const describedBy = describedByTokens.length ? [...new Set(describedByTokens)].join(' ') : undefined;

  const control = validChild
    ? cloneElement(children, {
        id: fieldId,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        ...(error ? { 'aria-invalid': true } : {}),
        ...(required && children.props?.required === undefined ? { 'aria-required': true } : {}),
      })
    : children;

  return (
    <div className={cn('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={fieldId} className="block text-sm font-medium text-fg">
          {label}
          {required ? (
            <span className="ml-1 text-danger" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}
      {control}
      {hint ? (
        <p id={hintId} className="text-[13px] leading-[18px] text-fg-2">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-[13px] leading-[18px] font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Feedback({
  loading = false,
  error = null,
  empty = false,
  onRetry,
  loadingText = 'Đang tải dữ liệu…',
  emptyText = 'Chưa có dữ liệu.',
  emptyAction = null,
  className,
  children,
}) {
  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          'rounded-[16px] border border-line bg-raised p-6 shadow-[var(--shadow-card)]',
          className
        )}
      >
        <div className="flex items-center gap-3 text-sm font-medium text-fg-2">
          <Loader2 className="h-5 w-5 shrink-0 text-brand motion-safe:animate-spin" strokeWidth={1.75} aria-hidden="true" />
          <span>{loadingText}</span>
        </div>
        <div className="mt-4 space-y-3" aria-hidden="true">
          <div className="h-4 w-2/3 rounded-lg bg-line/70 motion-safe:animate-pulse" />
          <div className="h-4 w-full rounded-lg bg-line/60 motion-safe:animate-pulse" />
          <div className="h-4 w-5/6 rounded-lg bg-line/50 motion-safe:animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    const message = resolveError(error);
    return (
      <div
        role="alert"
        className={cn(
          'rounded-[16px] border border-danger/60 bg-raised p-6 shadow-[var(--shadow-card)]',
          className
        )}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" strokeWidth={1.75} aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-fg">Không thể tải dữ liệu</p>
              <p className="text-sm text-fg-2">{message}</p>
            </div>
          </div>
          {onRetry ? (
            <Button variant="outline" size="md" icon={RefreshCw} onClick={onRetry}>
              Thử lại
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (empty) {
    const isCustomNode = isValidElement(empty);
    const isObject = typeof empty === 'object' && empty !== null && !isCustomNode;
    const title = typeof empty === 'string' ? empty : isObject ? empty.title || emptyText : emptyText;
    const description = isObject ? empty.description : null;
    const action = (isObject ? empty.action : null) || emptyAction;

    return (
      <div
        className={cn(
          'rounded-[16px] border border-line bg-raised p-8 text-center shadow-[var(--shadow-card)]',
          className
        )}
      >
        {isCustomNode ? (
          empty
        ) : (
          <div className="mx-auto flex max-w-md flex-col items-center gap-3">
            <Inbox className="h-5 w-5 text-fg-2" strokeWidth={1.75} aria-hidden="true" />
            <p className="text-sm font-medium text-fg">{title}</p>
            {description ? <p className="text-sm text-fg-2">{description}</p> : null}
            {action ? <div className="mt-1">{action}</div> : null}
          </div>
        )}
      </div>
    );
  }

  return children ?? null;
}

export default Feedback;
