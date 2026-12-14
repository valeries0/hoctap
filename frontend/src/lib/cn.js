import { twMerge } from 'tailwind-merge';

// Ghép class có điều kiện và gỡ xung đột Tailwind (class đứng sau thắng): cn('w-full', cond && 'w-auto', ['c', 'd'])
export const cn = (...args) => twMerge(args.flat(Infinity).filter(Boolean).join(' '));
