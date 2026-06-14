/**
 * 默认管理员用户种子模块 —— 启动时幂等注入「admin」内置账号
 *
 * @remarks
 * - 设计原理：
 *   - 唯一键采用 `username='admin'`，与用户表的 username 唯一索引一致，避免重复创建；
 *   - 直接写入 user_roles 中间表绑定 permission='admin' 的内置管理员角色，保证默认账号天然拥有全部菜单权限；
 *   - 仅在「用户不存在」时写入密码摘要，存在时不覆盖，避免每次重启重置用户已修改的密码；
 *   - 对外仍通过 username 识别，前端据此隐藏所有操作按钮（与 RoleTable 内置角色保护策略对齐）。
 * - 复用：复用 user-service 中的 hashPassword 算法（同算法格式 `scrypt:salt:hash`）；不污染 Controller 层。
 */
import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { RoleEntity } from '../db/entities/role.entity.js';
import { UserEntity } from '../db/entities/user.entity.js';
import { DEFAULT_ADMIN_PERMISSION } from './seed-default-roles.js';
import { hashPassword } from '../services/password.js';

/** 默认管理员账号的用户名，前端据此识别并禁止任何操作 */
export const DEFAULT_ADMIN_USERNAME = 'admin';

/** 默认管理员账号的初始密码（首次创建时写入） */
const DEFAULT_ADMIN_PASSWORD = 'Admin@123456';

/** 默认管理员账号的固定展示信息 */
const DEFAULT_ADMIN_USER = {
  nickname: '系统管理员',
  status: 'normal' as const,
  remark: '系统内置账号，自动绑定管理员角色，禁止修改或删除',
};

/**
 * 注入或刷新默认管理员账号
 *
 * @param dataSource - 已初始化的 TypeORM DataSource。
 *
 * @remarks
 * 副作用：
 * - 用户不存在时插入一行 users 并写入 user_roles 关联到 admin 角色；
 * - 用户已存在时仅刷新昵称/状态/备注，并强制保证 user_roles 中包含 admin 角色；
 * - 不覆盖已存在用户的密码与其它角色绑定；幂等，可在每次启动安全调用。
 *
 * @example
 * await seedDefaultAdminUser(dataSource);
 */
export async function seedDefaultAdminUser(dataSource: DataSource): Promise<void> {
  await dataSource.transaction(async (manager) => {
    // 原因：必须先拿到内置管理员角色 ID，否则无法建立 user_roles 关联
    const adminRole = await manager.getRepository(RoleEntity).findOne({
      where: { permission: DEFAULT_ADMIN_PERMISSION },
    });
    if (!adminRole) {
      // 原因：seedDefaultRoles 必须先于本脚本执行；缺失视为启动顺序错误，直接抛出便于排查
      throw new Error('默认管理员角色缺失，无法绑定默认账号，请确认 seedDefaultRoles 已先行执行');
    }
    const userId = await upsertAdminUser(manager);
    await ensureAdminRoleBinding(manager, userId, adminRole.id);
  });
  console.log(`[seed-default-admin-user] 已同步默认管理员账号: ${DEFAULT_ADMIN_USERNAME}`);
}

/** 创建或刷新默认管理员账号行，返回用户 ID */
async function upsertAdminUser(manager: EntityManager): Promise<string> {
  const userRepo = manager.getRepository(UserEntity);
  const existing = await userRepo.findOne({ where: { username: DEFAULT_ADMIN_USERNAME } });
  if (existing) {
    // 原因：仅刷新展示字段，不覆盖密码，避免重启重置用户已变更的凭据
    existing.nickname = DEFAULT_ADMIN_USER.nickname;
    existing.status = DEFAULT_ADMIN_USER.status;
    existing.remark = DEFAULT_ADMIN_USER.remark;
    await userRepo.save(existing);
    return existing.id;
  }
  const created = userRepo.create({
    id: randomUUID(),
    username: DEFAULT_ADMIN_USERNAME,
    nickname: DEFAULT_ADMIN_USER.nickname,
    status: DEFAULT_ADMIN_USER.status,
    remark: DEFAULT_ADMIN_USER.remark,
    passwordHash: hashPassword(DEFAULT_ADMIN_PASSWORD),
  });
  const saved = await userRepo.save(created);
  return saved.id;
}

/**
 * 确保默认账号已绑定内置管理员角色
 *
 * @remarks
 * - 仅追加，不删除其它角色绑定（虽然默认账号通常只绑定 admin 一个角色，但保留扩展性）；
 * - 通过 QueryBuilder.relation API 仅操作 user_roles 中间表，避免级联保存 RoleEntity。
 */
async function ensureAdminRoleBinding(
  manager: EntityManager,
  userId: string,
  adminRoleId: string,
): Promise<void> {
  const relationQB = manager.createQueryBuilder().relation(UserEntity, 'roles').of(userId);
  const current = await relationQB.loadMany<RoleEntity>();
  if (current.some((role) => role.id === adminRoleId)) return;
  await relationQB.add(adminRoleId);
}
