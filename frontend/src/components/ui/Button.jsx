import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

const base =
  'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-[transform,background-color,opacity,color,box-shadow] duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50';

export const buttonVariants = {
  primary: 'bg-inv text-inv-fg hover:opacity-90',
  secondary: 'bg-fg/10 text-fg hover:bg-fg/15',
  outline: 'border border-line-2 text-fg hover:bg-hover',
  ghost: 'text-fg-2 hover:bg-hover hover:text-fg',
  danger: 'bg-danger/15 text-danger hover:bg-danger/25',
  brand: 'bg-brand text-white hover:brightness-110',
};

export const buttonSizes = {
  xs: 'h-7 gap-1.5 rounded-lg px-2.5 text-xs',
  sm: 'h-8 rounded-lg px-3 text-[13px]',
  md: 'h-10 rounded-xl px-4 text-sm',
  lg: 'h-12 rounded-2xl px-6 text-base',
  icon: 'h-9 w-9 rounded-xl',
  'icon-sm': 'h-8 w-8 rounded-lg',
};

// <Button to="/x"> -> Link; <Button href="..."> -> a; còn lại là button. icon: component biểu tượng hiện bên trái.
const Button = forwardRef(function Button({ variant = 'secondary', size = 'md', loading, icon: Icon, iconRight: IconRight, className, children, to, href, type = 'button', disabled, ...rest }, ref) {
  const cls = cn(base, buttonVariants[variant], buttonSizes[size], className);
  const content = (
    <>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {children}
      {IconRight && !loading ? <IconRight className="h-4 w-4 shrink-0" aria-hidden /> : null}
    </>
  );
  if (to) return <Link ref={ref} to={to} className={cls} aria-disabled={disabled} {...rest}>{content}</Link>;
  if (href) return <a ref={ref} href={href} className={cls} {...rest}>{content}</a>;
  return <button ref={ref} type={type} className={cls} disabled={disabled || loading} {...rest}>{content}</button>;
});

export default Button;
