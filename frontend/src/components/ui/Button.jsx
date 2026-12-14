import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

const base =
  'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-[transform,background-color,color,border-color,box-shadow] duration-150 motion-safe:enabled:active:scale-[0.97]';

const disabledStyles =
  'disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-line disabled:bg-line disabled:text-fg-2 disabled:hover:bg-line disabled:hover:text-fg-2 aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:border-line aria-disabled:bg-line aria-disabled:text-fg-2 aria-disabled:hover:bg-line aria-disabled:hover:text-fg-2';

export const buttonVariants = {
  primary: 'bg-inv text-inv-fg hover:bg-inv-hover',
  secondary: 'bg-fg/10 text-fg hover:bg-fg/15',
  outline: 'border border-line-2 bg-raised text-fg hover:bg-hover',
  ghost: 'text-fg-2 hover:bg-hover hover:text-fg',
  danger: 'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
  brand: 'bg-brand text-brand-fg hover:bg-brand-hover',
};

export const buttonSizes = {
  xs: 'min-h-11 min-w-11 gap-1.5 rounded-xl px-3 text-xs',
  sm: 'min-h-11 min-w-11 rounded-xl px-3.5 text-[13px]',
  md: 'min-h-11 min-w-11 rounded-xl px-4 text-sm',
  lg: 'min-h-12 min-w-11 rounded-xl px-6 text-base',
  icon: 'h-11 w-11 min-h-11 min-w-11 rounded-xl',
  'icon-sm': 'h-11 w-11 min-h-11 min-w-11 rounded-xl',
};

// <Button to="/x"> -> Link; <Button href="..."> -> a; còn lại là button. icon: component biểu tượng hiện bên trái.
const Button = forwardRef(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    icon: Icon,
    iconRight: IconRight,
    className,
    children,
    to,
    href,
    type = 'button',
    disabled,
    onClick,
    ...rest
  },
  ref
) {
  const isDisabled = Boolean(disabled || loading);
  const cls = cn(base, buttonVariants[variant], buttonSizes[size], disabledStyles, className);
  const content = (
    <>
      {loading ? (
        <Loader2 className="h-5 w-5 shrink-0 motion-safe:animate-spin" strokeWidth={1.75} aria-hidden="true" />
      ) : Icon ? (
        <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      ) : null}
      {children}
      {IconRight && !loading ? (
        <IconRight className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      ) : null}
    </>
  );

  if (to || href) {
    if (isDisabled) {
      return (
        <span ref={ref} role="link" aria-disabled="true" className={cls} {...rest}>
          {content}
        </span>
      );
    }
    if (to) {
      return (
        <Link ref={ref} to={to} className={cls} onClick={onClick} {...rest}>
          {content}
        </Link>
      );
    }
    return (
      <a ref={ref} href={href} className={cls} onClick={onClick} {...rest}>
        {content}
      </a>
    );
  }

  return (
    <button ref={ref} type={type} className={cls} disabled={isDisabled} onClick={onClick} {...rest}>
      {content}
    </button>
  );
});

export default Button;
