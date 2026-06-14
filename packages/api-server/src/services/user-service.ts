/**
 * 用户 Service —— 用户 CRUD、密码重置与角色分配
 *
 * @remarks
 * - 设计原理：Service 负责字段校验、账号唯一性、密码摘要和角色 ID 存在性，Repository 只处理持久化。
 * - 当前仅实现管理端用户资料维护，不引入登录鉴权流程。
 */
import type {
  CreateUserRecord,
  CreateUserRequest,
  UpdateUserRecord,
  UpdateUserRequest,
  User,
  UserGender,
  UserListQuery,
  UserPage,
  UserStatus,
} from '../models/user.js';
import { TypeOrmRoleRepository } from '../repositories/role-repository.js';
import { TypeOrmUserRepository } from '../repositories/user-repository.js';
import { isUserGender, isUserStatus } from './user-query.js';
import { DEFAULT_ADMIN_USERNAME } from '../scripts/seed-default-admin-user.js';
import { hashPassword } from './password.js';

/** 默认重置密码；当前管理端未提供登录能力，仅作为后续接入认证的安全占位 */
const DEFAULT_RESET_PASSWORD = 'Aa123456';

export class UserService {
  /**
   * 构造用户服务
   *
   * @param userRepo - 用户持久化仓库。
   * @param roleRepo - 角色仓库，用于校验分配角色 ID。
   * @returns 用户服务实例。
   *
   * @example
   * const service = new UserService(userRepo, roleRepo);
   *
   * @remarks
   * 副作用：无。
   */
  constructor(
    private readonly userRepo: TypeOrmUserRepository,
    private readonly roleRepo: TypeOrmRoleRepository,
  ) {}

  async listUsers(query: UserListQuery): Promise<UserPage> {
    return this.userRepo.list(query);
  }

  async createUser(req: CreateUserRequest): Promise<User> {
    await this.validateRequest(req);
    const record: CreateUserRecord = { ...req, passwordHash: hashPassword(req.password) };
    return this.userRepo.create(record);
  }

  async updateUser(id: string, req: UpdateUserRequest): Promise<User> {
    const existing = await this.userRepo.findById(id);
    if (!existing) throw new Error(`用户 ${id} 不存在`);
    // 原因：默认 admin 账号为系统内置数据，禁止任何修改，避免破坏内置全权限账号
    this.assertNotDefaultAdmin(existing.username, '默认管理员账号不允许修改');
    const merged: CreateUserRequest = { ...existing, ...req, password: DEFAULT_RESET_PASSWORD };
    await this.validateRequest(merged, id, false);
    const updated = await this.userRepo.update(id, req as UpdateUserRecord);
    return updated!;
  }

  async deleteUser(id: string): Promise<boolean> {
    const existing = await this.userRepo.findById(id);
    // 原因：默认 admin 账号不允许删除，缺失会导致系统失去内置全权限账号
    if (existing) this.assertNotDefaultAdmin(existing.username, '默认管理员账号不允许删除');
    return this.userRepo.delete(id);
  }

  async resetPassword(id: string, password = DEFAULT_RESET_PASSWORD): Promise<User> {
    const existing = await this.userRepo.findById(id);
    if (!existing) throw new Error(`用户 ${id} 不存在`);
    // 原因：默认 admin 账号密码由部署方自行维护，不允许通过管理端重置
    this.assertNotDefaultAdmin(existing.username, '默认管理员账号不允许重置密码');
    this.validatePassword(password);
    const updated = await this.userRepo.updatePassword(id, hashPassword(password));
    return updated!;
  }

  async assignRoles(id: string, roleIds: string[]): Promise<User> {
    const existing = await this.userRepo.findById(id);
    if (!existing) throw new Error(`用户 ${id} 不存在`);
    // 原因：默认 admin 账号必须始终绑定内置管理员角色，禁止从前端调整其角色集
    this.assertNotDefaultAdmin(existing.username, '默认管理员账号不允许调整角色');
    await this.validateRoleIds(roleIds);
    const updated = await this.userRepo.update(id, { roleIds });
    return updated!;
  }

  /** 命中默认管理员账号时统一抛错，集中维护保护策略 */
  private assertNotDefaultAdmin(username: string, message: string): void {
    if (username === DEFAULT_ADMIN_USERNAME) throw new Error(message);
  }

  private async validateRequest(req: CreateUserRequest, currentId?: string, requirePassword = true): Promise<void> {
    if (!req.username?.trim()) throw new Error('用户名称不能为空');
    if (!req.nickname?.trim()) throw new Error('用户昵称不能为空');
    if (requirePassword) this.validatePassword(req.password);
    if (req.phone?.trim() && !/^1\d{10}$/.test(req.phone.trim())) throw new Error('手机号格式不正确');
    if (req.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.email.trim())) throw new Error('邮箱格式不正确');
    if (req.status && !isUserStatus(req.status)) throw new Error('用户状态必须是 normal 或 disabled');
    if (req.gender && !isUserGender(req.gender)) throw new Error('用户性别必须是 male、female 或 unknown');
    await this.validateUsernameUnique(req.username.trim(), currentId);
    await this.validateRoleIds(req.roleIds ?? []);
  }

  private validatePassword(password: string): void {
    if (!password || password.length < 6) throw new Error('用户密码至少 6 位');
  }

  private async validateUsernameUnique(username: string, currentId?: string): Promise<void> {
    // 原因：admin 是系统内置默认账号保留用户名，禁止用户占用，避免和默认账号撞键
    if (!currentId && username === DEFAULT_ADMIN_USERNAME) {
      throw new Error('用户名 admin 为系统保留');
    }
    const existing = await this.userRepo.findByUsername(username);
    if (existing && existing.id !== currentId) {
      // 原因：用户名称后续会作为登录账号，重复会导致认证对象不确定。
      throw new Error('用户名称已存在');
    }
  }

  private async validateRoleIds(roleIds: string[]): Promise<void> {
    const ids = Array.from(new Set(roleIds.map((id) => id.trim()).filter(Boolean)));
    if (ids.length === 0) return;
    const roles = await this.roleRepo.listAll();
    const roleIdSet = new Set(roles.map((role) => role.id));
    if (ids.some((id) => !roleIdSet.has(id))) {
      // 原因：分配不存在的角色会留下无效授权引用。
      throw new Error('分配角色包含不存在的角色');
    }
  }
}

/** 用户状态和性别类型重新导出，供 Controller 收窄 query 使用 */
export type { UserGender, UserStatus };
