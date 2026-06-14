/**
 * 深浅主题应用 —— 在 :root 切换 .dark 类
 *
 * 设计原理：
 * - 与 globals.css 中 `.dark` 选择器对齐（Tailwind darkMode = 'class'）
 * - 纯函数，便于在 main.tsx 启动期同步执行，避免首屏闪色
 */
export type ThemeMode = 'light' | 'dark';

/**
 * 把深浅模式写入文档根元素
 * 设计：始终 toggle 单一 `.dark` 类，不引入额外类名，保持与官方 shadcn/ui 一致
 */
export function applyThemeMode(mode: ThemeMode): void {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.dataset.themeMode = mode;
}
