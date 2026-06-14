/**
 * AppLayout —— 标准管理后台外壳
 *
 * 设计原理：
 * - 使用 shadcn-ui 的 SidebarProvider 包裹整体，使内部 Sidebar 能消费上下文
 * - 左右两栏：固定宽度 Sidebar + 自适应内容区（SidebarInset 提供独立滚动容器语义）
 * - 高度 100vh + overflow 控制确保内容区独立滚动，侧边栏始终可见
 */
import type { ReactNode } from 'react';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <SidebarProvider defaultOpen className="h-screen w-screen overflow-hidden">
      <Sidebar />
      <SidebarInset className="flex min-w-0 flex-1 flex-col">
        <Header />
        {/* 内容区：SidebarInset 已是 main，这里用 div 承载滚动避免嵌套 main */}
        <div className="flex-1 overflow-y-auto bg-muted/30 p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
