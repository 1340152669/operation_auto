/**
 * 根组件 —— 装配 AuthProvider、登录页与 AppLayout 路由
 *
 * 设计原理：
 * - AuthProvider 必须包到最外层，子树才能消费登录态
 * - 登录页 /login 不需要 AppLayout（侧边栏 + Header），用 LayoutSwitch 决定是否套外壳
 * - Toaster 挂在根组件保证任意路由/弹层调用 toast() 都能命中
 */
import { useLocation } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { AppRoutes } from '@/routes';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/hooks/useAuth';

/** 不需要 AppLayout 外壳的路径前缀（登录页等） */
const STANDALONE_PATHS = ['/login'];

function LayoutSwitch({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const standalone = STANDALONE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  // 原因：登录页需要全屏居中卡片，AppLayout 的侧边栏与 Header 会破坏布局
  return standalone ? <>{children}</> : <AppLayout>{children}</AppLayout>;
}

export default function App() {
  return (
    <AuthProvider>
      <LayoutSwitch>
        <AppRoutes />
      </LayoutSwitch>
      {/* 全局通知容器：右上角展示，遵循 sonner 默认无障碍配置 */}
      <Toaster position="top-right" richColors />
    </AuthProvider>
  );
}
