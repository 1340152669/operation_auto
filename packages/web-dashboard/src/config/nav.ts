/**
 * 导航菜单数据源 —— 单一真相来源
 *
 * 设计原理：
 * - 路由表与侧边栏菜单共享同一份描述，避免双源维护
 * - 仅声明导航项；具体页面组件由路由表懒加载
 * - 通过可选 `children` 表达二级菜单：父项作为分组（不直接路由跳转），子项才有 `to`
 */
import {
  LayoutDashboard,
  Workflow,
  History,
  Settings,
  Users,
  ShieldCheck,
  ListTree,
  BookText,
} from 'lucide-react';
import type { ComponentType } from 'react';

/** 单个导航项（叶子节点：必须带 to；分组节点：必须带 children） */
export interface NavItem {
  /** 显示文本 */
  label: string;
  /** 左侧图标组件 */
  icon: ComponentType<{ className?: string }>;
  /** 路由路径；分组节点可省略 */
  to?: string;
  /** 二级菜单子项；存在时父项作为分组容器 */
  children?: NavItem[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: '概览', icon: LayoutDashboard },
  { to: '/workflows', label: '工作流', icon: Workflow },
  { to: '/runs', label: '执行记录', icon: History },
  {
    label: '系统设置',
    icon: Settings,
    children: [
      { to: '/settings/users', label: '用户管理', icon: Users },
      { to: '/settings/roles', label: '角色管理', icon: ShieldCheck },
      { to: '/settings/menus', label: '菜单管理', icon: ListTree },
      { to: '/settings/dictionaries', label: '字典管理', icon: BookText },
    ],
  },
];
