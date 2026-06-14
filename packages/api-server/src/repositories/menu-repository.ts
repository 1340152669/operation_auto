/**
 * TypeORM 版 MenuRepository —— 菜单数据持久化
 *
 * @remarks
 * - 设计原理：Repository 只做 CRUD、筛选和实体映射，树形编排留给 Service。
 * - 副作用：所有写操作直接落 PostgreSQL。
 */
import { randomUUID } from 'node:crypto';
import type { DataSource, Repository } from 'typeorm';
import { MenuEntity } from '../db/entities/menu.entity.js';
import type { CreateMenuRequest, Menu, MenuListQuery, UpdateMenuRequest } from '../models/menu.js';

export class TypeOrmMenuRepository {
  /** 由 DataSource 派生的菜单实体仓库 */
  private readonly repo: Repository<MenuEntity>;

  /**
   * 构造菜单仓库
   *
   * @param dataSource - 已初始化的 TypeORM DataSource。
   * @returns 菜单仓库实例。
   *
   * @example
   * const repo = new TypeOrmMenuRepository(ds);
   *
   * @remarks
   * 副作用：无。仅保存实体仓库引用。
   */
  constructor(dataSource: DataSource) {
    this.repo = dataSource.getRepository(MenuEntity);
  }

  async list(query: MenuListQuery): Promise<Menu[]> {
    const qb = this.repo.createQueryBuilder('menu');
    if (query.name?.trim()) {
      // 原因：菜单筛选需要保留层级上下文，Service 会用命中节点反推祖先。
      qb.andWhere('menu.name ILIKE :name', { name: `%${query.name.trim()}%` });
    }
    if (query.status) {
      // 原因：状态是受限枚举，精确筛选即可。
      qb.andWhere('menu.status = :status', { status: query.status });
    }
    const rows = await qb.orderBy('menu.sortOrder', 'ASC').addOrderBy('menu.createdAt', 'ASC').getMany();
    return rows.map(toDomain);
  }

  async listAll(): Promise<Menu[]> {
    const rows = await this.repo.find({ order: { sortOrder: 'ASC', createdAt: 'ASC' } });
    return rows.map(toDomain);
  }

  async findById(id: string): Promise<Menu | undefined> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? toDomain(row) : undefined;
  }

  /**
   * 按业务键查找菜单
   *
   * @param menuKey - 菜单业务键（不可改的代码锚点）
   * @returns 菜单实体或 undefined
   *
   * @remarks
   * 副作用：无；用于 menu-key-registry 与新建时的唯一性校验。
   */
  async findByMenuKey(menuKey: string): Promise<Menu | undefined> {
    const row = await this.repo.findOne({ where: { menuKey } });
    return row ? toDomain(row) : undefined;
  }

  async create(req: CreateMenuRequest): Promise<Menu> {
    const entity = this.repo.create(toCreateEntity(req));
    const saved = await this.repo.save({ ...entity, id: randomUUID() });
    return toDomain(saved);
  }

  async update(id: string, req: UpdateMenuRequest): Promise<Menu | undefined> {
    const existing = await this.repo.findOne({ where: { id } });
    if (!existing) return undefined;
    Object.assign(existing, toUpdateEntity(req));
    const saved = await this.repo.save(existing);
    return toDomain(saved);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.repo.delete({ id });
    return (result.affected ?? 0) > 0;
  }
}

function toCreateEntity(req: CreateMenuRequest): Partial<MenuEntity> {
  const isButton = req.type === 'button';
  return {
    // 原因：null 与空字符串均视为顶级菜单，统一落库为 null
    parentId: typeof req.parentId === 'string' && req.parentId.trim() ? req.parentId : null,
    menuKey: req.menuKey.trim(),
    type: req.type,
    icon: !isButton && req.icon?.trim() ? req.icon.trim() : null,
    sortOrder: req.sortOrder,
    name: req.name.trim(),
    isExternal: isButton ? false : req.isExternal ?? false,
    routePath: !isButton && req.routePath?.trim() ? req.routePath.trim() : null,
    permission: req.permission?.trim() ? req.permission.trim() : null,
    visibleStatus: isButton ? 'show' : req.visibleStatus ?? 'show',
    status: req.status ?? 'normal',
  };
}

function toUpdateEntity(req: UpdateMenuRequest): Partial<MenuEntity> {
  const out: Partial<MenuEntity> = {};
  // 原因：menuKey 是代码侧稳定标识，更新接口必须忽略，避免运营修改后割裂代码引用
  // 原因：parentId 区分三态—— undefined=不修改，null/""=改为顶级菜单，非空字符串=改挂到该父节点
  if (req.parentId !== undefined) {
    out.parentId = typeof req.parentId === 'string' && req.parentId.trim() ? req.parentId : null;
  }
  if (req.type !== undefined) out.type = req.type;
  if (req.icon !== undefined) out.icon = req.icon?.trim() ? req.icon.trim() : null;
  if (req.sortOrder !== undefined) out.sortOrder = req.sortOrder;
  if (req.name !== undefined) out.name = req.name.trim();
  if (req.isExternal !== undefined) out.isExternal = req.isExternal;
  if (req.routePath !== undefined) out.routePath = req.routePath?.trim() ? req.routePath.trim() : null;
  if (req.permission !== undefined) out.permission = req.permission?.trim() ? req.permission.trim() : null;
  if (req.visibleStatus !== undefined) out.visibleStatus = req.visibleStatus;
  if (req.status !== undefined) out.status = req.status;
  if (req.type === 'button') {
    // 原因：按钮是权限叶子节点，切换类型时需要清理旧路由/图标外链字段。
    out.icon = null;
    out.isExternal = false;
    out.routePath = null;
    out.visibleStatus = 'show';
  }
  return out;
}

function toDomain(row: MenuEntity): Menu {
  return {
    id: row.id,
    parentId: row.parentId ?? undefined,
    // 原因：列在迁移期允许为空；正常数据应当总有值，缺失时回退为空字符串方便上层日志定位
    menuKey: row.menuKey ?? '',
    type: row.type,
    icon: row.icon ?? undefined,
    sortOrder: row.sortOrder,
    name: row.name,
    isExternal: row.isExternal,
    routePath: row.routePath ?? undefined,
    permission: row.permission ?? undefined,
    visibleStatus: row.visibleStatus,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
