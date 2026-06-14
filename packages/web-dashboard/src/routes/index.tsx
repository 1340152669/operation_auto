/**
 * 路由表 —— 集中声明所有页面路由
 *
 * @remarks
 * - 设计原理：
 *   - 路由集中维护，避免散落到各页面文件；
 *   - 使用 lazy + Suspense 实现按路由分包，初次加载更快；
 *   - 受保护路由统一通过 RequireAuth 包裹，并按 `lib/permissions/menu-keys` 注入页面级 menuKey，
 *     未授权时由 RequireAuth 渲染兜底，登录页在守卫之外；
 *   - 通过 menuKey 解析当前 permission 再校验，菜单管理中的 permission 即唯一权限编码源。
 * - SOLID：路由声明只编排守卫与页面，menuKey 字典在 `@/lib/permissions` 单点维护。
 */
import { lazy, Suspense, type ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { RequireAuth } from './RequireAuth';
import { MENU_KEYS, type MenuKeyInput } from '@/lib/permissions';

const DashboardPage = lazy(() => import('@/pages/Dashboard'));
const WorkflowsPage = lazy(() => import('@/pages/Workflows'));
const WorkflowCreatePage = lazy(() => import('@/pages/WorkflowCreate'));
const WorkflowEditPage = lazy(() => import('@/pages/WorkflowEdit'));
const RunsPage = lazy(() => import('@/pages/Runs'));
const RunDetailPage = lazy(() => import('@/pages/RunDetail'));
const NotFoundPage = lazy(() => import('@/pages/NotFound'));
const SettingsUsersPage = lazy(() => import('@/pages/settings/Users'));
const SettingsRolesPage = lazy(() => import('@/pages/settings/Roles'));
const SettingsMenusPage = lazy(() => import('@/pages/settings/Menus'));
const SettingsDictionariesPage = lazy(() => import('@/pages/settings/Dictionaries'));
const LoginPage = lazy(() => import('@/pages/Login'));

/**
 * 包装受保护页面，统一守卫 + 懒加载 + 可选 menuKey
 *
 * @param children - 实际渲染的页面元素
 * @param menuKey - 进入页面所需的菜单业务键；不传表示仅校验登录态
 */
function Protected({ children, menuKey }: { children: ReactNode; menuKey?: MenuKeyInput }) {
  return <RequireAuth menuKey={menuKey}>{children}</RequireAuth>;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">加载中…</div>}>
      <Routes>
        {/* 登录页：不走 AppLayout 与 RequireAuth */}
        <Route path="/login" element={<LoginPage />} />
        {/* 概览页：登录即可访问；保留 menuKey 方便未来收紧 */}
        <Route path="/" element={<Protected menuKey={MENU_KEYS.overview}><DashboardPage /></Protected>} />
        {/* 工作流主菜单：路由级仅校验"页面可见"主菜单 key，列表数据由 workflow.view 按钮权限控制 */}
        <Route path="/workflows" element={<Protected menuKey={MENU_KEYS.workflow.list}><WorkflowsPage /></Protected>} />
        {/* 工作流写操作：路由级要求创建/编辑权限，避免直接通过 URL 绕过按钮隐藏 */}
        <Route path="/workflows/new" element={<Protected menuKey={MENU_KEYS.workflow.create}><WorkflowCreatePage /></Protected>} />
        <Route path="/workflows/:id/edit" element={<Protected menuKey={MENU_KEYS.workflow.update}><WorkflowEditPage /></Protected>} />
        <Route path="/runs" element={<Protected menuKey={MENU_KEYS.run.list}><RunsPage /></Protected>} />
        {/* 执行详情：列表页与详情页同属「查看运行」语义，复用 run.view */}
        <Route path="/runs/:runId" element={<Protected menuKey={MENU_KEYS.run.view}><RunDetailPage /></Protected>} />
        <Route path="/workflows/:id/runs/:runId" element={<Protected menuKey={MENU_KEYS.run.view}><RunDetailPage /></Protected>} />
        {/* 系统设置：父级无独立页面，进入时重定向到首个子项 */}
        <Route path="/settings" element={<Navigate to="/settings/users" replace />} />
        <Route path="/settings/users" element={<Protected menuKey={MENU_KEYS.user.list}><SettingsUsersPage /></Protected>} />
        <Route path="/settings/roles" element={<Protected menuKey={MENU_KEYS.role.list}><SettingsRolesPage /></Protected>} />
        <Route path="/settings/menus" element={<Protected menuKey={MENU_KEYS.menu.list}><SettingsMenusPage /></Protected>} />
        <Route path="/settings/dictionaries" element={<Protected menuKey={MENU_KEYS.dictionary.list}><SettingsDictionariesPage /></Protected>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
