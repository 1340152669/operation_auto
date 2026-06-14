/**
 * 默认角色种子模块 —— 启动时幂等注入「管理员」角色
 *
 * @remarks
 * - 设计原理：
 *   - 唯一键采用 `permission='admin'`，与角色表的 unique 索引一致，避免重复创建；
 *   - 角色与菜单为多对多（@ManyToMany），授权通过 RoleEntity.menus 关系写入 role_menus 中间表；
 *   - 每次启动以「菜单全集」全量重置管理员关联，保证管理员永远拥有最新菜单的全部权限；
 *   - 不依赖 Service 层校验，直接操作 Repository 实体，避免业务校验对启动注入产生副作用。
 * - 复用：仅引入 RoleEntity / MenuEntity，不污染 Service / Controller。
 */
import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { RoleEntity } from '../db/entities/role.entity.js';
import { MenuEntity } from '../db/entities/menu.entity.js';

/** 默认管理员角色的权限字符，前端据此识别并禁止操作 */
export const DEFAULT_ADMIN_PERMISSION = 'admin';

/** 默认管理员角色固定展示信息 */
const DEFAULT_ADMIN_ROLE = {
  name: '管理员',
  permission: DEFAULT_ADMIN_PERMISSION,
  sortOrder: 0,
  status: 'normal' as const,
  remark: '系统内置角色，拥有全部菜单权限，禁止修改或删除',
};

/**
 * 注入或刷新默认管理员角色
 *
 * @param dataSource - 已初始化的 TypeORM DataSource
 *
 * @remarks
 * 副作用：可能向 roles 表插入或更新一行，并通过多对多关系重置该角色在 role_menus 中的关联；幂等，可在每次启动时安全调用。
 *
 * @example
 * await seedDefaultRoles(dataSource);
 */
export async function seedDefaultRoles(dataSource: DataSource): Promise<void> {
  // 原因：管理员需要拥有「所有菜单权限」，每次启动取最新菜单全集，避免后续新增菜单后默认角色权限滞后
  const allMenuIds = (
    await dataSource.getRepository(MenuEntity).find({ select: { id: true } })
  ).map((m) => m.id);

  await dataSource.transaction(async (manager) => {
    const roleId = await upsertAdminRole(manager);
    await replaceRoleMenus(manager, roleId, allMenuIds);
  });

  console.log(`[seed-default-roles] 已同步管理员角色，菜单权限数: ${allMenuIds.length}`);
}

/** 创建或刷新管理员角色行，返回角色 ID */
async function upsertAdminRole(manager: EntityManager): Promise<string> {
  const roleRepo = manager.getRepository(RoleEntity);
  const existing = await roleRepo.findOne({ where: { permission: DEFAULT_ADMIN_PERMISSION } });
  if (existing) {
    existing.name = DEFAULT_ADMIN_ROLE.name;
    existing.sortOrder = DEFAULT_ADMIN_ROLE.sortOrder;
    existing.status = DEFAULT_ADMIN_ROLE.status;
    existing.remark = DEFAULT_ADMIN_ROLE.remark;
    await roleRepo.save(existing);
    return existing.id;
  }
  const created = roleRepo.create({
    id: randomUUID(),
    name: DEFAULT_ADMIN_ROLE.name,
    permission: DEFAULT_ADMIN_ROLE.permission,
    sortOrder: DEFAULT_ADMIN_ROLE.sortOrder,
    status: DEFAULT_ADMIN_ROLE.status,
    remark: DEFAULT_ADMIN_ROLE.remark,
  });
  const saved = await roleRepo.save(created);
  return saved.id;
}

/**
 * 全量重置某角色在中间表中的菜单关联
 *
 * @remarks
 * 通过 QueryBuilder.relation API 仅操作 role_menus，避免级联写回 menus 主表
 */
async function replaceRoleMenus(manager: EntityManager, roleId: string, menuIds: string[]): Promise<void> {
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
