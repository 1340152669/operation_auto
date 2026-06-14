/**
 * useThemeMode —— 深浅主题状态 + 水波纹切换
 *
 * 设计原理：
 * - 单一职责：只管「light / dark」状态切换与持久化
 * - 初始值：localStorage 优先；缺省时跟随系统 `prefers-color-scheme`，
 *   既给用户首次访问的合理默认，也尊重用户之后的显式选择
 * - 水波动画委托给 runWithRipple，与主题色切换共用 view-transition
 */
import { useCallback, useEffect, useState } from 'react';
import { applyThemeMode, type ThemeMode } from '@/lib/theme/applyThemeMode';
import { runWithRipple, type RippleOrigin } from '@/lib/theme/runWithRipple';

/** localStorage 键：与主题色 key 同前缀，便于运维/排查 */
const STORAGE_KEY = 'operation-auto:theme-mode';

/** 同步读取首次加载的模式，避免首帧闪色 */
function readInitialMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // 隐私模式直接走系统偏好
  }
  // 跟随系统：matchMedia 在 SSR/旧浏览器可能不存在，做兜底
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

/**
 * 深浅主题 Hook
 *
 * @returns 当前模式、切换函数
 *
 * @example
 * const { mode, toggle } = useThemeMode();
 * <button onClick={(e) => toggle({ x: e.clientX, y: e.clientY })}>
 */
export function useThemeMode() {
  const [mode, setMode] = useState<ThemeMode>(readInitialMode);

  useEffect(() => {
    applyThemeMode(mode);
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // 持久化失败不阻断切换
    }
  }, [mode]);

  /** 切换深浅，附带水波纹动画；origin 通常为按钮中心 */
  const toggle = useCallback((origin?: RippleOrigin) => {
    runWithRipple(() => setMode((prev) => (prev === 'dark' ? 'light' : 'dark')), origin);
  }, []);

  return { mode, toggle };
}
