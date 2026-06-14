/**
 * 认证 Service —— 登录校验与登录 Profile 组装
 *
 * @remarks
 * - 设计原理：
 *   - 登录入口收口在 `login(username, password)`：校验账号 → 校验密码 → 创建会话 → 组装 profile；
 *   - `loadProfile(userId)` 复用同一份 profile 组装逻辑，供 /me 与登录响应共用，避免重复实现；
 *   - 权限编码 = 角色绑定的所有菜单节点（含 button）的 permission 去重；
 *   - 菜单树 = 角色绑定的菜单中 directory/menu 类型，剔除停用/隐藏，按 sortOrder 升序拼接；
 *   - 管理员（permission='admin'）直接拥有全部菜单与权限编码，避免 seed 之外维护一份白名单。
 * - 单职责：只负责认证流程与权限聚合；session 持久化交给 SessionStore，密码摘要交给 password 模块。
 */
import type { TypeOrmMenuRepository } from '../repositories/menu-repository.js';
import type { TypeOrmRoleRepository } from '../repositories/role-repository.js';
import type { TypeOrmUserRepository } from '../repositories/user-repository.js';
import type { Menu } from '../models/menu.js';
import type { Role } from '../models/role.js';
import type { User } from '../models/user.js';
import type { AuthProfile, LoginRequest } from '../models/auth.js';
import { verifyPassword } from './password.js';
import type { SessionStore } from './session-store.js';
import { DEFAULT_ADMIN_PERMISSION } from '../scripts/seed-default-roles.js';

/** 登录成功的内部返回 */
export interface LoginResult {
  /** 新创建的 sessionId，由 Controller 写入 cookie */
  sessionId: string;
  /** 登录用户的 profile，附带菜单与权限编码 */
  profile: AuthProfile;
}

export class AuthService {
  /**
   * 构造认证服务
   *
   * @param userRepo - 用户仓库，用于读取登录凭据。
   * @param roleRepo - 角色仓库，用于读取角色全集（管理员/普通用户共用）。
   * @param menuRepo - 菜单仓库，用于权限菜单聚合与树形重组。
   * @param sessions - 会话存储，登录成功创建会话、退出销毁会话。
   * @returns 认证服务实例。
   *
   * @remarks
   * 副作用：无。仅保存依赖引用。
   */
  constructor(
    private readonly userRepo: TypeOrmUserRepository,
    private readonly roleRepo: TypeOrmRoleRepository,
    private readonly menuRepo: TypeOrmMenuRepository,
    private readonly sessions: SessionStore,
  ) {}

  /**
   * 登录并创建会话
   *
   * @param req - 登录请求体。
   * @returns sessionId 与登录 profile。
   * @throws Error 用户不存在 / 密码错误 / 账号已停用。
   *
   * @remarks
   * 副作用：成功时在 SessionStore 中新增一条会话记录。
   */
  async login(req: LoginRequest): Promise<LoginResult> {
    const username = req.username?.trim();
    if (!username) throw new Error('请输入用户名');
    if (!req.password) throw new Error('请输入密码');
    const credential = await this.userRepo.findCredentialByUsername(username);
    // 原因：统一返回「账号或密码错误」，避免暴露用户名是否存在
    if (!credential || !verifyPassword(req.password, credential.passwordHash)) {
      throw new Error('账号或密码错误');
    }
    if (credential.user.status === 'disabled') throw new Error('账号已停用，请联系管理员');
    const profile = await this.buildProfile(credential.user);
    const sessionId = this.sessions.create(credential.user.id);
    return { sessionId, profile };
  }

  /**
   * 通过用户 ID 加载登录 profile
   *
   * @param userId - 用户主键。
   * @returns 登录 profile；用户不存在或停用时返回 undefined。
   *
   * @remarks
   * 副作用：无。/me 接口与中间件共享此方法，保证菜单/权限始终最新。
   */
  async loadProfile(userId: string): Promise<AuthProfile | undefined> {
    const user = await this.userRepo.findById(userId);
    if (!user || user.status === 'disabled') return undefined;
    return this.buildProfile(user);
  }

  /** 销毁会话，对应退出登录 */
  logout(sessionId: string): void {
    this.sessions.destroy(sessionId);
  }

  /** 组装登录 profile：聚合角色、权限编码与菜单树 */
  private async buildProfile(user: User): Promise<AuthProfile> {
    const allRoles = await this.roleRepo.listAll();
    const userRoles = allRoles.filter((role) => user.roleIds.includes(role.id) && role.status === 'normal');
    const allMenus = await this.menuRepo.listAll();
    const isAdmin = userRoles.some((role) => role.permission === DEFAULT_ADMIN_PERMISSION);
    // 原因：管理员显式拥有全部菜单，避免依赖 role_menus 关系滞后导致权限缺失
    const grantedMenuIds = isAdmin
      ? new Set(allMenus.map((m) => m.id))
      : aggregateMenuIds(userRoles);
    // 原因：管理员的「权限编码」必须与菜单管理中现存的 permission 字段一一对应（含已停用/隐藏节点），
    //       避免被 status/visibleStatus 过滤后出现「管理员却没有某个编码」的语义错位；
    //       菜单树（左侧导航）仍按 normal+show 过滤，仅影响展示。
    const ownedMenusForPermission = isAdmin
      ? allMenus
      : allMenus.filter((m) => grantedMenuIds.has(m.id) && m.status === 'normal');
    const permissions = collectPermissions(ownedMenusForPermission);
    // 原因：menuKeys 给前端按 menuKey 查 permission，必须包含按钮节点（不出现在 menus 树里）
    const menuKeys = collectMenuKeys(ownedMenusForPermission);
    const menusForTree = allMenus.filter(
      (m) => grantedMenuIds.has(m.id) && m.status === 'normal' && m.type !== 'button' && m.visibleStatus !== 'hide',
    );
    const menus = buildMenuTree(menusForTree);
    return { user, roles: userRoles, permissions, menus, menuKeys };
  }
}

/** 汇总用户角色拥有的菜单 ID 集合（去重） */
function aggregateMenuIds(roles: Role[]): Set<string> {
  const ids = new Set<string>();
  for (const role of roles) {
    for (const id of role.menuIds) ids.add(id);
  }
  return ids;
}

/** 收集授权菜单中所有非空的 permission 编码 */
function collectPermissions(menus: Menu[]): string[] {
  const set = new Set<string>();
  for (const menu of menus) {
    if (menu.permission?.trim()) set.add(menu.permission.trim());
  }
  return Array.from(set);
}

/**
 * 收集 menuKey → permission 扁平映射
 *
 * @remarks
 * - 跳过 menuKey 或 permission 为空的菜单；
 * - 按钮节点也包含在内，前端可据此为按钮做"按 menuKey 显隐"。
 */
function collectMenuKeys(menus: Menu[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const menu of menus) {
    const key = menu.menuKey?.trim();
    const code = menu.permission?.trim();
    if (key && code) out[key] = code;
  }
  return out;
}

/**
 * 构建菜单树
 *
 * @remarks
 * - 输入是扁平菜单数组，按 (parentId 或顶级) 串联；
 * - 已在调用方按 sortOrder 升序，组内保留顺序；
 * - 父级缺失（被停用/隐藏过滤掉）时，子节点视为顶级，避免「孤儿菜单」丢失。
 */
function buildMenuTree(menus: Menu[]): Menu[] {
  const byId = new Map<string, Menu>();
  for (const m of menus) byId.set(m.id, { ...m, children: [] });
  const roots: Menu[] = [];
  for (const m of byId.values()) {
    const parent = m.parentId ? byId.get(m.parentId) : undefined;
    if (parent) {
      parent.children!.push(m);
    } else {
      roots.push(m);
    }
  }
  return roots;
}
