/**
 * 角色 Service —— 角色 CRUD 与业务校验
 *
 * @remarks
 * - 设计原理：Service 负责字段规则、唯一性和菜单 ID 合法性，Repository 仅处理持久化。
 * - 菜单权限只校验存在性，不在当前阶段引入用户鉴权或角色绑定关系。
 */
import type { CreateRoleRequest, Role, RoleListQuery, RolePage, RoleStatus, UpdateRoleRequest } from '../models/role.js';
import { TypeOrmMenuRepository } from '../repositories/menu-repository.js';
import { TypeOrmRoleRepository } from '../repositories/role-repository.js';
import { isRoleStatus } from './role-query.js';
import { DEFAULT_ADMIN_PERMISSION } from '../scripts/seed-default-roles.js';

export class RoleService {
  /**
   * 构造角色服务
   *
   * @param roleRepo - 角色持久化仓库。
   * @param menuRepo - 菜单仓库，用于校验授权菜单 ID。
   * @returns 角色服务实例。
   *
   * @example
   * const service = new RoleService(roleRepo, menuRepo);
   *
   * @remarks
   * 副作用：无。
   */
  constructor(
    private readonly roleRepo: TypeOrmRoleRepository,
    private readonly menuRepo: TypeOrmMenuRepository,
  ) {}

  async listRoles(query: RoleListQuery): Promise<RolePage> {
    return this.roleRepo.list(query);
  }

  async createRole(req: CreateRoleRequest): Promise<Role> {
    await this.validateRequest(req);
    return this.roleRepo.create(req);
  }

  async updateRole(id: string, req: UpdateRoleRequest): Promise<Role> {
    const existing = await this.roleRepo.findById(id);
    if (!existing) throw new Error(`角色 ${id} 不存在`);
    // 原因：默认管理员角色为系统内置数据，禁止任何修改，避免破坏全权限语义
    if (existing.permission === DEFAULT_ADMIN_PERMISSION) {
      throw new Error('默认管理员角色不允许修改');
    }
    const merged: CreateRoleRequest = { ...existing, ...req };
    await this.validateRequest(merged, id);
    const updated = await this.roleRepo.update(id, req);
    return updated!;
  }

  async deleteRole(id: string): Promise<boolean> {
    const existing = await this.roleRepo.findById(id);
    // 原因：默认管理员角色不允许删除，缺失会导致系统失去内置全权限角色
    if (existing?.permission === DEFAULT_ADMIN_PERMISSION) {
      throw new Error('默认管理员角色不允许删除');
    }
    return this.roleRepo.delete(id);
  }

  private async validateRequest(req: CreateRoleRequest, currentId?: string): Promise<void> {
    if (!req.name?.trim()) throw new Error('角色名称不能为空');
    if (!req.permission?.trim()) throw new Error('权限字符不能为空');
    if (!Number.isInteger(req.sortOrder) || req.sortOrder < 0) throw new Error('角色顺序必须是非负整数');
    if (req.status && !isRoleStatus(req.status)) throw new Error('角色状态必须是 normal 或 disabled');
    await this.validatePermissionUnique(req.permission.trim(), currentId);
    await this.validateMenuIds(req.menuIds ?? []);
  }

  private async validatePermissionUnique(permission: string, currentId?: string): Promise<void> {
    // 原因：admin 是系统内置默认角色保留权限字符，禁止用户角色占用，避免和默认角色撞键
    if (!currentId && permission === DEFAULT_ADMIN_PERMISSION) {
      throw new Error('权限字符 admin 为系统保留');
    }
    const existing = await this.roleRepo.findByPermission(permission);
    if (existing && existing.id !== currentId) {
      // 原因：权限字符后续会作为鉴权标识，重复会让角色匹配结果不确定。
      throw new Error('权限字符已存在');
    }
  }

  private async validateMenuIds(menuIds: string[]): Promise<void> {
    const ids = Array.from(new Set(menuIds.map((id) => id.trim()).filter(Boolean)));
    if (ids.length === 0) return;
    const menus = await this.menuRepo.listAll();
    const menuIdSet = new Set(menus.map((menu) => menu.id));
    if (ids.some((id) => !menuIdSet.has(id))) {
      // 原因：授权菜单不存在时保存角色会留下无效权限引用。
      throw new Error('菜单权限包含不存在的菜单');
    }
  }
}

/** 角色状态标签映射仅保留在前端，后端只维护协议枚举 */
export type { RoleStatus };
