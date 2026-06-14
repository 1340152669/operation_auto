/**
 * ThemeModeToggle —— Header 的深浅主题切换按钮
 *
 * 设计原理：
 * - 圆形按钮放置在 Header 右上角，水波从按钮中心发起，避免画面跳变
 * - 当前是深色 → 显示「太阳」图标暗示「点击切回亮色」；反之显示「月亮」
 * - 动画由 useThemeMode 内部统一处理（基于 View Transitions API）
 */
import { Moon, Sun } from 'lucide-react';
import { useRef } from 'react';
import { useThemeMode } from '@/hooks/useThemeMode';
import { cn } from '@/lib/utils';

export function ThemeModeToggle() {
  const { mode, toggle } = useThemeMode();
  const ref = useRef<HTMLButtonElement | null>(null);

  /** 计算按钮中心：水波从「点击按钮处」发起 */
  const handleClick = () => {
    const el = ref.current;
    if (!el) {
      toggle();
      return;
    }
    const rect = el.getBoundingClientRect();
    toggle({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  };

  const isDark = mode === 'dark';

  return (
    <button
      ref={ref}
      type="button"
      onClick={handleClick}
      aria-label={isDark ? '切换到亮色主题' : '切换到深色主题'}
      title={isDark ? '亮色主题' : '深色主题'}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background',
        'transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      {/* 当前是深色 → 提示用户点击可回到亮色，因此显示太阳；反之亦然 */}
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
