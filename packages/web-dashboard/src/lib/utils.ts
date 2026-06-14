/**
 * className 合并工具 —— shadcn-ui 约定
 *
 * 设计原理：
 * - clsx 处理条件类名拼接
 * - tailwind-merge 处理 Tailwind 冲突类（后写覆盖前写），避免 `p-2 p-4` 同时生效
 *
 * @example
 * cn('p-2', condition && 'p-4', 'text-sm')
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
