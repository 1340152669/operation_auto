/**
 * 应用入口 —— 注册根组件、路由与全局样式
 *
 * 设计原理：
 * - StrictMode 帮助在开发期暴露副作用问题
 * - BrowserRouter 提供 history 路由（部署时需后端配合 fallback 到 index.html）
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { applyThemeMode, type ThemeMode } from '@/lib/theme/applyThemeMode';
import './styles/globals.css';

// 启动前同步应用持久化的深浅主题，避免首屏闪色（FOUC）
try {
  const storedMode = window.localStorage.getItem('operation-auto:theme-mode');
  const initialMode: ThemeMode =
    storedMode === 'dark' || storedMode === 'light'
      ? storedMode
      : window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  applyThemeMode(initialMode);
} catch {
  // 隐私模式 / 服务端渲染等场景静默忽略，由 hook 的 useEffect 兜底
}

const container = document.getElementById('root');
if (!container) throw new Error('找不到挂载点 #root');

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
