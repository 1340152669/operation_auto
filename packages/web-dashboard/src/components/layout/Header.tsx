/**
 * Header —— 内容区顶部栏
 *
 * 设计原理：
 * - 与 Sidebar 顶部品牌区高度对齐（h-14），形成水平基线
 * - 左侧：SidebarTrigger（折叠图标） + 当前菜单标题，标题来自动态菜单匹配
 * - 右侧：主题切换 + 用户信息 + 退出登录按钮
 * - 标题与左侧菜单联动：在 AuthProfile.menus 中递归查找匹配的路由路径
 */
import { useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { ThemeModeToggle } from '@/components/layout/ThemeModeToggle';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import type { Menu } from '@/api/menus';

/** 默认标题：用于未匹配到任何菜单项的路径（如 404） */
const DEFAULT_TITLE = '运维仪表盘';

/** 路径匹配规则：根路径精确匹配，其它前缀匹配 */
function matchPath(pathname: string, routePath?: string): boolean {
  if (!routePath) return false;
  if (routePath === '/') return pathname === '/';
  return pathname === routePath || pathname.startsWith(`${routePath}/`);
}

/** 在菜单树中递归查找当前路径对应的菜单名称 */
function resolveTitle(pathname: string, menus: Menu[]): string {
  for (const node of menus) {
    if (matchPath(pathname, node.routePath)) return node.name;
    if (node.children?.length) {
      const childMatch = resolveTitle(pathname, node.children);
      if (childMatch !== DEFAULT_TITLE) return childMatch;
    }
  }
  return DEFAULT_TITLE;
}

export function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { profile, logout } = useAuth();
  const title = resolveTitle(pathname, profile?.menus ?? []);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      // 原因：退出是用户主动动作，失败或过期都只回登录页，不携带当前页面 redirect
      navigate('/login', { replace: true });
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-background px-6">
      {/* 左侧：折叠按钮 + 当前菜单标题 */}
      <div className="flex items-center gap-3">
        <SidebarTrigger className="text-foreground" />
        <h1 className="text-sm font-medium text-foreground">{title}</h1>
      </div>
      <div className="flex items-center gap-3 text-sm">
        <ThemeModeToggle />
        {profile && (
          <>
            {/* 用户标识 + 退出按钮：登录态才渲染，避免登录页等无 profile 场景报错 */}
            <span className="text-muted-foreground">{profile.user.nickname || profile.user.username}</span>
            <Button variant="ghost" size="sm" onClick={handleLogout} className="gap-1">
              <LogOut className="h-4 w-4" />
              退出
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
