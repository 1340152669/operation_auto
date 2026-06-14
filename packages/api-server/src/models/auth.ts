/**
 * 认证相关数据模型 —— 登录响应契约
 *
 * @remarks
 * - 设计原理：登录成功后一次性返回 user / roles / permissions / menuTree，
 *   前端拿到即可初始化路由守卫、侧边栏、按钮显隐，避免多次往返；
 * - 复用 User、Role、Menu 现有模型类型，只新增「权限编码扁平数组」与「树状菜单」两个组合契约。
 */
import type { Menu } from './menu.js';
import type { Role } from './role.js';
import type { User } from './user.js';

/** 登录请求体 */
export interface LoginRequest {
  /** 用户名（与 User.username 对齐） */
  username: string;
  /** 明文密码 */
  password: string;
}

/** 登录成功响应；同时被 /api/auth/me 复用 */
export interface AuthProfile {
  /** 当前登录用户基础信息（不含密码摘要） */
  user: User;
  /** 用户拥有的角色明细 */
  roles: Role[];
  /** 角色聚合后的权限编码（去重，含菜单 permission 与按钮 permission） */
  permissions: string[];
  /**
   * 用户拥有权限的菜单树（仅 directory/menu 节点，已剔除停用与隐藏；
   * 按钮节点的 permission 仅出现在 permissions 中）
   */
  menus: Menu[];
  /**
   * 用户可见的 menuKey → 当前 permission 扁平映射
   *
   * @remarks
   * - 含目录、菜单、按钮三类节点，前端按 menuKey 查 permission 再做按钮显隐；
   * - 与 `permissions` 数组冗余但语义不同：`permissions` 是用户拥有的编码集合，
   *   `menuKeys` 用于把代码里写的 menuKey 解析为当前 permission；
   * - 仅包含用户被授权的菜单节点（管理员包含全量）。
   */
  menuKeys: Record<string, string>;
}
