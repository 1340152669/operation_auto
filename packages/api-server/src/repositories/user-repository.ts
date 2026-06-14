/**
 * TypeORM 版 UserRepository —— 用户数据持久化（@ManyToMany 角色关系方案）
 *
 * @remarks
 * - 设计原理：用户基础资料和角色关系分开写入；事务保证 users 与 user_roles 一致。
 * - 读取时只投影安全字段，对外不返回 passwordHash。
 */
import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { RoleEntity } from '../db/entities/role.entity.js';
import { UserEntity } from '../db/entities/user.entity.js';
import type { CreateUserRecord, UpdateUserRecord, User, UserListQuery, UserPage } from '../models/user.js';

export class TypeOrmUserRepository {
  /** 用户主表仓库 */
  private readonly repo: Repository<UserEntity>;

  /**
   * 构造用户仓库
   *
   * @param dataSource - 已初始化的 TypeORM DataSource。
   * @returns 用户仓库实例。
   *
   * @example
   * const repo = new TypeOrmUserRepository(ds);
   *
   * @remarks
   * 副作用：无。仅保存数据源和仓库引用。
   */
  constructor(private readonly dataSource: DataSource) {
    this.repo = dataSource.getRepository(UserEntity);
  }

  async list(query: UserListQuery): Promise<UserPage> {
    const qb = this.repo.createQueryBuilder('user').leftJoinAndSelect('user.roles', 'role');
    if (query.username) qb.andWhere('user.username ILIKE :username', { username: `%${query.username}%` });
    if (query.phone) qb.andWhere('user.phone ILIKE :phone', { phone: `%${query.phone}%` });
    if (query.status) qb.andWhere('user.status = :status', { status: query.status });
    if (query.createdAtFrom) qb.andWhere('user.createdAt >= :createdAtFrom', { createdAtFrom: query.createdAtFrom });
    if (query.createdAtTo) qb.andWhere('user.createdAt <= :createdAtTo', { createdAtTo: query.createdAtTo });
    // 原因：leftJoin 多对多会放大行数，使用实体分页避免中间表导致分页错位。
    const [rows, total] = await qb
      .orderBy('user.createdAt', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    return { items: rows.map(toDomain), total, page: query.page, pageSize: query.pageSize };
  }

  async findById(id: string): Promise<User | undefined> {
    const row = await this.repo.findOne({ where: { id }, relations: { roles: true } });
    return row ? toDomain(row) : undefined;
  }

  async findByUsername(username: string): Promise<User | undefined> {
    const row = await this.repo.findOne({ where: { username }, relations: { roles: true } });
    return row ? toDomain(row) : undefined;
  }

  /**
   * 根据用户名读取登录所需的完整记录（含密码摘要）
   *
   * @remarks
   * - 仅供 AuthService 登录校验使用，避免把 passwordHash 泄漏到对外的 User 模型；
   * - 复用 findByUsername 的查询能力，但额外返回密码摘要字段。
   */
  async findCredentialByUsername(username: string): Promise<{ user: User; passwordHash: string } | undefined> {
    const row = await this.repo.findOne({ where: { username }, relations: { roles: true } });
    if (!row) return undefined;
    return { user: toDomain(row), passwordHash: row.passwordHash };
  }

  async create(req: CreateUserRecord): Promise<User> {
    const id = randomUUID();
    const roleIds = uniqueIds(req.roleIds ?? []);
    return this.dataSource.transaction(async (manager) => {
      const entity = manager.create(UserEntity, { ...toCreateEntity(req), id });
      await manager.save(entity);
      await this.replaceRoles(manager, id, roleIds);
      const saved = await manager.findOneOrFail(UserEntity, { where: { id }, relations: { roles: true } });
      return toDomain(saved);
    });
  }

  async update(id: string, req: UpdateUserRecord): Promise<User | undefined> {
    return this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(UserEntity, { where: { id } });
      if (!existing) return undefined;
      Object.assign(existing, toUpdateEntity(req));
      await manager.save(existing);
      // 原因：仅显式传入 roleIds 时才覆盖授权关系，普通资料修改不应清空角色。
      if (req.roleIds !== undefined) await this.replaceRoles(manager, id, uniqueIds(req.roleIds));
      const saved = await manager.findOneOrFail(UserEntity, { where: { id }, relations: { roles: true } });
      return toDomain(saved);
    });
  }

  async delete(id: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      // 原因：当前未配置级联删除，先清空 user_roles，避免删除用户后留下悬挂关系。
      await this.replaceRoles(manager, id, []);
      const result = await manager.delete(UserEntity, { id });
      return (result.affected ?? 0) > 0;
    });
  }

  async updatePassword(id: string, passwordHash: string): Promise<User | undefined> {
    return this.update(id, { passwordHash });
  }

  /**
   * 全量替换某用户在中间表中的角色关联
   *
   * @remarks
   * 使用 relation API 直接操作 user_roles，避免级联保存 RoleEntity。
   */
  private async replaceRoles(manager: EntityManager, userId: string, roleIds: string[]): Promise<void> {
    const relationQB = manager.createQueryBuilder().relation(UserEntity, 'roles').of(userId);
    const current = await relationQB.loadMany<RoleEntity>();
    const currentIds = current.map((role) => role.id);
    if (currentIds.length > 0) await relationQB.remove(currentIds);
    if (roleIds.length > 0) await relationQB.add(roleIds);
  }
}

function toCreateEntity(req: CreateUserRecord): Partial<UserEntity> {
  return {
    username: req.username.trim(),
    nickname: req.nickname.trim(),
    phone: optionalTrim(req.phone),
    email: optionalTrim(req.email),
    gender: req.gender,
    status: req.status ?? 'normal',
    passwordHash: req.passwordHash,
    remark: optionalTrim(req.remark),
  };
}

function toUpdateEntity(req: UpdateUserRecord): Partial<UserEntity> {
  const out: Partial<UserEntity> = {};
  if (req.username !== undefined) out.username = req.username.trim();
  if (req.nickname !== undefined) out.nickname = req.nickname.trim();
  if (req.phone !== undefined) out.phone = optionalTrim(req.phone);
  if (req.email !== undefined) out.email = optionalTrim(req.email);
  if (req.gender !== undefined) out.gender = req.gender;
  if (req.status !== undefined) out.status = req.status;
  if (req.passwordHash !== undefined) out.passwordHash = req.passwordHash;
  if (req.remark !== undefined) out.remark = optionalTrim(req.remark);
  return out;
}

function uniqueIds(ids: string[]): string[] {
  return Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
}

function optionalTrim(value?: string): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function toDomain(row: UserEntity): User {
  return {
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    gender: row.gender ?? undefined,
    status: row.status,
    roleIds: (row.roles ?? []).map((role) => role.id),
    remark: row.remark ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
