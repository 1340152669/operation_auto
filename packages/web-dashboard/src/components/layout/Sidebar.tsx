/**
 * Sidebar —— 左侧导航菜单（动态菜单树）
 *
 * 设计原理：
 * - 菜单数据源来自 AuthProfile.menus（后端按角色授权返回），不再依赖静态 NAV_ITEMS
 * - 路由匹配、折叠分组行为与旧版一致；菜单类型 tree / directory / menu 映射：
 *   - directory 类型：渲染为分组（同 SidebarNavGroup 逻辑，可折叠）
 *   - menu 类型：渲染为叶子项
 * - 图标：后端存储的 icon 是 lucide kebab-case 名称，通过 LazyMenuIcon 按需加载
 * - 折叠模式：collapsible="icon" 支持收起为仅图标，由 Header 中的 SidebarTrigger 触发
 * - 路由匹配：`/` 用精确匹配，其它路径用前缀匹配，避免子路径丢失高亮
 */
import { Link, useLocation } from 'react-router-dom';
import {
  Sidebar as ShadSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronRight } from 'lucide-react';
import { LazyMenuIcon } from '@/components/menu/menu-icons';
import { useAuth } from '@/hooks/useAuth';
import type { Menu } from '@/api/menus';

/**
 * 判断叶子导航项是否处于选中态
 * 设计：根路径需精确匹配，否则任意子路由都会让概览常亮
 */
function isItemActive(pathname: string, item: { routePath?: string }): boolean {
  if (!item.routePath) return false;
  if (item.routePath === '/') return pathname === '/';
  return pathname === item.routePath || pathname.startsWith(`${item.routePath}/`);
}

/** 判断分组是否有任一子节点处于激活态 */
function hasActiveChild(pathname: string, children?: Menu[]): boolean {
  if (!children) return false;
  return children.some((c) => isItemActive(pathname, c));
}

export function Sidebar() {
  const { pathname } = useLocation();
  const { profile } = useAuth();
  // 原因：profile.initializing 期间 menus 可为空，不做特殊处理保持空白侧栏
  const menus = profile?.menus ?? [];

  return (
    <ShadSidebar collapsible="icon" className="border-r">
      {/* 品牌标识 */}
      <SidebarHeader className="h-14 justify-center border-b px-5 group-data-[collapsible=icon]:px-2">
        <span className="text-base font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
          Operation Auto
        </span>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {renderNodes(menus, pathname)}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t px-5 py-3 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
        v0.1.0
      </SidebarFooter>
    </ShadSidebar>
  );
}

/** 递归渲染菜单节点：directory → 折叠分组，menu → 叶子链接 */
function renderNodes(nodes: Menu[], pathname: string): React.ReactNode[] {
  return nodes.map((node) => {
    // directory 类型有子节点 → 渲染可折叠分组
    const subNodes = node.children?.filter((c) => c.type !== 'button');
    if (node.type === 'directory' && subNodes && subNodes.length > 0) {
      return <NavGroup key={node.id} node={node} subNodes={subNodes} pathname={pathname} />;
    }
    return <NavItem key={node.id} node={node} pathname={pathname} />;
  });
}

/** 叶子菜单项 */
function NavItem({ node, pathname }: { node: Menu; pathname: string }) {
  const active = isItemActive(pathname, node);
  return (
    <SidebarMenuItem key={node.id}>
      <SidebarMenuButton asChild isActive={active} tooltip={node.name}>
        <Link to={node.routePath ?? '#'}>
          <LazyMenuIcon name={node.icon} className="h-4 w-4" />
          <span>{node.name}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** 可折叠分组（对应后端 type=directory） */
function NavGroup({ node, subNodes, pathname }: { node: Menu; subNodes: Menu[]; pathname: string }) {
  const active = hasActiveChild(pathname, subNodes);
  return (
    <Collapsible defaultOpen={active} asChild>
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton tooltip={node.name} isActive={active}>
            <LazyMenuIcon name={node.icon} className="h-4 w-4" />
            <span>{node.name}</span>
            <ChevronRight
              className="ml-auto h-4 w-4 shrink-0 transition-transform duration-200 data-[state=open]:rotate-90 group-data-[collapsible=icon]:hidden"
            />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="flex flex-col">
            {subNodes.map((child) => (
              <SidebarMenuItem key={child.id} className="ml-4">
                <SidebarMenuButton asChild isActive={isItemActive(pathname, child)}>
                  <Link to={child.routePath ?? '#'}>
                    <LazyMenuIcon name={child.icon} className="h-4 w-4" />
                    <span>{child.name}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </div>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
}