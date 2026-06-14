/**
 * 水波纹切换工具 —— 把任意 DOM 副作用包装为「从指定坐标扩散」的过渡动画
 *
 * 设计原理：
 * - 单一职责：只负责「调用 startViewTransition + 写入坐标 CSS 变量 + 切换标记类」
 * - 让主题色 hook 与深浅模式 hook 共用，避免重复 + 保持视觉一致
 * - 不支持 View Transitions API 的浏览器（Safari/Firefox 旧版）直接同步执行 mutate，
 *   保证功能不退化
 */

/** 触发坐标；缺省时退化为屏幕右上角，避免无坐标时动画跳变到中心 */
export interface RippleOrigin {
  x: number;
  y: number;
}

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

/**
 * 在水波纹动画中执行 DOM 变更
 *
 * @param mutate 真正修改 DOM/状态的副作用函数（同步）
 * @param origin 水波起点（视口坐标）；省略则使用右上角默认位置
 *
 * @example
 * runWithRipple(() => setDark(true), { x: 320, y: 24 });
 */
export function runWithRipple(mutate: () => void, origin?: RippleOrigin): void {
  const root = document.documentElement;

  // 写入坐标变量供 CSS 关键帧消费
  if (origin) {
    root.style.setProperty('--theme-ripple-x', `${origin.x}px`);
    root.style.setProperty('--theme-ripple-y', `${origin.y}px`);
  } else {
    root.style.setProperty('--theme-ripple-x', `${window.innerWidth - 64}px`);
    root.style.setProperty('--theme-ripple-y', '32px');
  }

  const doc = document as DocumentWithVT;
  if (typeof doc.startViewTransition !== 'function') {
    // Fallback：直接执行，无动画
    mutate();
    return;
  }

  root.classList.add('theme-ripple-active');
  const transition = doc.startViewTransition(() => {
    mutate();
  });
  void transition.finished.finally(() => {
    root.classList.remove('theme-ripple-active');
  });
}
