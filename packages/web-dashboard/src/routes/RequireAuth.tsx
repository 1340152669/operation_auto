/**
 * RequireAuth —— 受保护路由守卫（登录态 + 可选 menuKey 权限）
 *
 * @remarks
 * - 设计原理：
 *   - 在 AuthContext 还在初始化时显示 loading，避免闪现登录页；
 *   - 未登录时 Navigate 到 `/login?redirect=<当前路径>`，把回跳目标写到地址栏 query，
 *     与 401 自动跳转保持同一个回跳协议，刷新地址栏也能保留回跳目标；
 *   - 主动退出时只跳纯 `/login`，避免上一账号页面污染下一账号登录后的默认落点；
 *   - 可选 `menuKey`：传入时通过 `usePermission().hasMenu` 解析为当前 permission 后判定，
 *     命中才渲染 children，未命中渲染 `NoPermission` 兜底（保留 AppLayout 的侧栏）；
 *   - 不耦合具体页面：AppRoutes 为每个受保护路由套一层即可，新增权限点不动本文件。
 * - SOLID：单一职责（守卫），开闭原则（加权限校验在此一处扩展）。
 */
import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usePermission } from '@/hooks/usePermission';
import type { MenuKeyInput } from '@/lib/permissions';
import { buildLoginPath } from '@/lib/auth-redirect';

interface RequireAuthProps {
  /** 受保护页面的 React 子节点 */
  children: ReactNode;
  /** 进入此页面要求的 menuKey；不传表示仅校验登录态 */
  menuKey?: MenuKeyInput;
}

export function RequireAuth({ children, menuKey }: RequireAuthProps) {
  const { initializing, profile, loggingOut } = useAuth();
  const { hasMenu } = usePermission();
  const location = useLocation();

  if (initializing) {
    // 原因：保留与全局加载态一致的轻量提示；避免在数据未就绪时触发跳转
    return <div className="p-6 text-sm text-muted-foreground">加载中…</div>;
  }
  if (!profile) {
    if (loggingOut) {
      // 原因：用户主动退出不是访问被拦截，不应携带当前页面作为下一次登录的 redirect
      return <Navigate to="/login" replace />;
    }
    // 原因：把回跳路径写入 ?redirect= 而非 state，便于 401 自动跳转与刷新地址栏共享同一回跳协议
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={buildLoginPath(from)} replace />;
  }
  // 原因：仅在调用方显式声明 menuKey 时才做权限校验，未传时保持原行为
  if (menuKey !== undefined && !hasMenu(menuKey)) {
    return <NoPermission />;
  }
  return <>{children}</>;
}

/**
 * 无权限兜底 —— 在受保护布局内渲染，避免空白页或重定向风暴
 *
 * @remarks
 * 副作用：无；纯展示。如需更复杂的占位，由设计稿决定后再扩展。
 */
function NoPermission() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-center">
      <div className="text-base font-medium text-foreground">没有访问权限</div>
      <p className="max-w-md text-sm text-muted-foreground">
        当前账号未被授予该页面的访问权限，请联系管理员调整角色权限或切换有权限的账号。
      </p>
    </div>
  );
}
