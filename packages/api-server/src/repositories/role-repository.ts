/**
 * TypeORM 版 RoleRepository —— 角色数据持久化（@ManyToMany 关系方案）
 *
 * @remarks
 * - 设计原理：
 *   - 角色与菜单为多对多，通过 RoleEntity.menus 关系映射到 role_menus 中间表，由 TypeORM 维护。
 *   - 写入时先按基础字段保存角色，再通过 createQueryBuilder().relation('menus') 全量重置授权，避免 cascade 误更新菜单本体。
 *   - 读取时使用 relations: ['menus']，再投影成 menuIds 字符串数组对外暴露。
 * - 副作用：所有写操作直接落 PostgreSQL；事务保证主表与中间表一致。
 */
import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { RoleEntity } from '../db/entities/role.entity.js';
import { MenuEntity } from '../db/entities/menu.entity.js';
import { UserEntity } from '../db/entities/user.entity.js';
import type { CreateRoleRequest, Role, RoleListQuery, RolePage, UpdateRoleRequest } from '../models/role.js';

export class TypeOrmRoleRepository {
  /** 角色主表仓库 */
  private readonly repo: Repository<RoleEntity>;
  /** DataSource 引用，事务时使用 */
  private readonly dataSource: DataSource;

  /**
   * 构造角色仓库
   *
   * @param dataSource - 已初始化的 TypeORM DataSource。
   * @returns 角色仓库实例。
   *
   * @example
   * const repo = new TypeOrmRoleRepository(ds);
   *
   * @remarks
   * 副作用：无。仅保存仓库引用。
   */
  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
    this.repo = dataSource.getRepository(RoleEntity);
  }

  async list(query: RoleListQuery): Promise<RolePage> {
    const qb = this.repo.createQueryBuilder('role').leftJoinAndSelect('role.menus', 'menu');
    if (query.name) qb.andWhere('role.name ILIKE :name', { name: `%${query.name}%` });
    if (query.permission) qb.andWhere('role.permission ILIKE :permission', { permission: `%${query.permission}%` });
    if (query.status) qb.andWhere('role.status = :status', { status: query.status });
    if (query.createdAtFrom) qb.andWhere('role.createdAt >= :createdAtFrom', { createdAtFrom: query.createdAtFrom });
    if (query.createdAtTo) qb.andWhere('role.createdAt <= :createdAtTo', { createdAtTo: query.createdAtTo });
    // 原因：leftJoin 多对多会让分页 take/skip 与行数错位，必须使用 paginated entity 模式
    const [rows, total] = await qb
      .orderBy('role.sortOrder', 'ASC')
      .addOrderBy('role.createdAt', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    return {
      items: rows.map(toDomain),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async findById(id: string): Promise<Role | undefined> {
    const row = await this.repo.findOne({ where: { id }, relations: { menus: true } });
    return row ? toDomain(row) : undefined;
  }

  async findByPermission(permission: string): Promise<Role | undefined> {
    const row = await this.repo.findOne({ where: { permission }, relations: { menus: true } });
    return row ? toDomain(row) : undefined;
  }

  /**
   * 查询全部角色
   *
   * @returns 按排序号和创建时间排列的角色列表。
   *
   * @example
   * const roles = await repo.listAll();
   *
   * @remarks
   * 副作用：只读数据库；用于用户分配角色前校验 roleIds 是否存在。
   */
  async listAll(): Promise<Role[]> {
    const rows = await this.repo.find({ relations: { menus: true }, order: { sortOrder: 'ASC', createdAt: 'DESC' } });
    return rows.map(toDomain);
  }

  async create(req: CreateRoleRequest): Promise<Role> {
    const id = randomUUID();
    const menuIds = uniqueIds(req.menuIds ?? []);
    return this.dataSource.transaction(async (manager) => {
      const entity = manager.create(RoleEntity, { ...toCreateEntity(req), id });
      await manager.save(entity);
      await this.replaceMenus(manager, id, menuIds);
      const saved = await manager.findOneOrFail(RoleEntity, { where: { id }, relations: { menus: true } });
      return toDomain(saved);
    });
  }

  async update(id: string, req: UpdateRoleRequest): Promise<Role | undefined> {
    return this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(RoleEntity, { where: { id } });
      if (!existing) return undefined;
      Object.assign(existing, toUpdateEntity(req));
      await manager.save(existing);
      // 原因：仅当请求显式传入 menuIds 时才覆盖中间表，避免无关更新清空角色权限
      if (req.menuIds !== undefined) {
        await this.replaceMenus(manager, id, uniqueIds(req.menuIds));
      }
      const saved = await manager.findOneOrFail(RoleEntity, { where: { id }, relations: { menus: true } });
      return toDomain(saved);
    });
  }

  async delete(id: string): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      // 原因：未启用 ON DELETE CASCADE，先解除菜单和用户关系再删除主表，避免遗留中间表行
      await this.replaceMenus(manager, id, []);
      await this.detachUsers(manager, id);
      const result = await manager.delete(RoleEntity, { id });
      return (result.affected ?? 0) > 0;
    });
  }

  /**
   * 全量替换某角色在中间表中的菜单关联
   *
   * @remarks
   * 使用 QueryBuilder 的 relation API：先 remove 旧关联，再 add 新关联，TypeORM 会直接操作 role_menus，不级联保存 MenuEntity 本身。
   */
  private async replaceMenus(manager: EntityManager, roleId: string, menuIds: string[]): Promise<void> {
    const relationQB = manager.createQueryBuilder().relation(RoleEntity, 'menus').of(roleId);
    const current = await manager
      .createQueryBuilder()
      .relation(RoleEntity, 'menus')
      .of(roleId)
      .loadMany<MenuEntity>();
    const currentIds = current.map((m) => m.id);
    if (currentIds.length > 0) await relationQB.remove(currentIds);
    if (menuIds.length > 0) await relationQB.add(menuIds);
  }

  /**
   * 解除角色与所有用户的关联
   *
   * @remarks
   * 通过 UserEntity.roles 拥有方删除 user_roles 行，避免删除角色时触发外键约束。
   */
  private async detachUsers(manager: EntityManager, roleId: string): Promise<void> {
    const users = await manager.createQueryBuilder().relation(RoleEntity, 'users').of(roleId).loadMany<UserEntity>();
    const userIds = users.map((user) => user.id);
    if (userIds.length === 0) return;
    await manager.createQueryBuilder().relation(UserEntity, 'roles').of(userIds).remove(roleId);
  }
}

function toCreateEntity(req: CreateRoleRequest): Partial<RoleEntity> {
  return {
    name: req.name.trim(),
    permission: req.permission.trim(),
    sortOrder: req.sortOrder,
    status: req.status ?? 'normal',
    remark: req.remark?.trim() ? req.remark.trim() : null,
  };
}

function toUpdateEntity(req: UpdateRoleRequest): Partial<RoleEntity> {
  const out: Partial<RoleEntity> = {};
  if (req.name !== undefined) out.name = req.name.trim();
  if (req.permission !== undefined) out.permission = req.permission.trim();
  if (req.sortOrder !== undefined) out.sortOrder = req.sortOrder;
  if (req.status !== undefined) out.status = req.status;
  if (req.remark !== undefined) out.remark = req.remark?.trim() ? req.remark.trim() : null;
  return out;
}

function uniqueIds(ids: string[]): string[] {
  return Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
}

function toDomain(row: RoleEntity): Role {
  return {
    id: row.id,
    name: row.name,
    permission: row.permission,
    sortOrder: row.sortOrder,
    status: row.status,
    menuIds: (row.menus ?? []).map((m) => m.id),
    remark: row.remark ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
