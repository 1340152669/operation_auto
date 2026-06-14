/**
 * 菜单种子脚本 —— 一次性写入与左侧菜单树一一对应的内置菜单（含按钮型权限节点）
 *
 * @remarks
 * - 设计原理：
 *   - 以 `menuKey` 作为业务幂等键，已存在则更新可变字段，不存在则插入；
 *     重复执行结果幂等，可安全多次运行；
 *   - 兼容旧数据：旧版本以 `(parentId, name)` 作为幂等键写入的菜单 menuKey 为空，
 *     新版命中同名旧节点时**原地回填 menuKey 而非新建**，并清理同 (parentId, name) 下
 *     残留的多条无 menuKey 重复记录，避免侧栏与菜单管理出现"双份"；
 *   - 同时写入「目录/菜单」与「按钮」三种类型节点，按钮节点用于 RBAC 控制页面内动作；
 *   - 权限编码采用 `system:<resource>:<action>` 三段式（运营可在菜单管理中修改）；
 *   - menuKey 是代码侧稳定标识，与 `permissions/menu-keys.ts` 中的 MENU_KEYS 一一对应。
 * - 双重入口：
 *   - 作为 bootstrap 启动子任务调用 `seedMenus(ds)`，确保运行时 menuKey 列有完整数据；
 *   - 作为 `node dist/scripts/seed-menus.js` CLI 单独运行（CI / 重置环境）。
 *
 * @example
 * pnpm --filter @operation-auto/api-server build
 * node packages/api-server/dist/scripts/seed-menus.js
 */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { IsNull, type DataSource } from 'typeorm';
import { createDataSource } from '../db/data-source.js';
import { MenuEntity } from '../db/entities/menu.entity.js';
import type { MenuType } from '../models/menu.js';
import { deactivateObsoleteMenus } from './seed-menu-obsolete.js';

/** 种子节点描述：用 `key` 表示 menuKey，与父节点引用复用 */
interface SeedNode {
  /** menuKey（写入 DB 的稳定业务键，与 `permissions/menu-keys.ts` 镜像） */
  key: string;
  /** 父节点 menuKey；顶级为空 */
  parentKey?: string;
  /** 菜单类型：directory 目录 / menu 叶子菜单 / button 操作按钮 */
  type: MenuType;
  /** lucide 图标 kebab-case 名称；按钮节点不展示侧栏，可省略 */
  icon?: string;
  /** 同级排序号 */
  sortOrder: number;
  /** 菜单展示名称 */
  name: string;
  /** 路由地址；目录与按钮节点可省略 */
  routePath?: string;
  /** 权限编码：默认值；运营可在菜单管理中修改，registry 会自动同步 */
  permission?: string;
}

// 与前端 packages/web-dashboard/src/lib/permissions/menu-keys.ts 中的 MENU_KEYS 一一对应
// 图标使用 lucide kebab-case key（前端 MenuIconPicker / LazyMenuIcon 仅接受这种格式）
const SEED_NODES: SeedNode[] = [
  // —— 一级菜单 ——
  { key: 'overview', type: 'menu', icon: 'layout-dashboard', sortOrder: 1, name: '概览', routePath: '/', permission: 'system:overview' },

  { key: 'workflows', type: 'menu', icon: 'workflow', sortOrder: 2, name: '工作流', routePath: '/workflows', permission: 'system:workflow' },
  // 工作流页面内按钮：查询/创建/编辑/删除/触发执行
  // 原因：将"列表 + 详情"的查询权限从主菜单 key 中拆出，主菜单 key 仅控制页面是否可见，按钮 key 控制接口访问权限
  { key: 'workflows.view', parentKey: 'workflows', type: 'button', sortOrder: 1, name: '工作流-查询', permission: 'system:workflow:view' },
  { key: 'workflows.create', parentKey: 'workflows', type: 'button', sortOrder: 2, name: '工作流-新建', permission: 'system:workflow:create' },
  { key: 'workflows.update', parentKey: 'workflows', type: 'button', sortOrder: 3, name: '工作流-修改', permission: 'system:workflow:update' },
  { key: 'workflows.delete', parentKey: 'workflows', type: 'button', sortOrder: 4, name: '工作流-删除', permission: 'system:workflow:delete' },
  { key: 'workflows.trigger', parentKey: 'workflows', type: 'button', sortOrder: 5, name: '工作流-执行', permission: 'system:workflow:trigger' },

  { key: 'runs', type: 'menu', icon: 'history', sortOrder: 3, name: '执行记录', routePath: '/runs', permission: 'system:run:list' },
  { key: 'runs.view', parentKey: 'runs', type: 'button', sortOrder: 1, name: '执行记录-查看', permission: 'system:run:view' },

  // —— 系统设置目录 ——
  { key: 'settings', type: 'directory', icon: 'settings', sortOrder: 4, name: '系统设置', permission: 'system:dir' },

  { key: 'settings.users', parentKey: 'settings', type: 'menu', icon: 'users', sortOrder: 1, name: '用户管理', routePath: '/settings/users', permission: 'system:user' },
  // 原因：用户管理同样把"列表/详情查询"独立为 *.view 按钮，主菜单 key 仅承担"页面可见"语义
  { key: 'settings.users.view', parentKey: 'settings.users', type: 'button', sortOrder: 1, name: '用户-查询', permission: 'system:user:view' },
  { key: 'settings.users.create', parentKey: 'settings.users', type: 'button', sortOrder: 2, name: '用户-新建', permission: 'system:user:create' },
  { key: 'settings.users.update', parentKey: 'settings.users', type: 'button', sortOrder: 3, name: '用户-修改', permission: 'system:user:update' },
  { key: 'settings.users.delete', parentKey: 'settings.users', type: 'button', sortOrder: 4, name: '用户-删除', permission: 'system:user:delete' },
  { key: 'settings.users.reset', parentKey: 'settings.users', type: 'button', sortOrder: 5, name: '用户-重置密码', permission: 'system:user:reset' },
  { key: 'settings.users.assign', parentKey: 'settings.users', type: 'button', sortOrder: 6, name: '用户-分配角色', permission: 'system:user:assign' },

  { key: 'settings.roles', parentKey: 'settings', type: 'menu', icon: 'shield-check', sortOrder: 2, name: '角色管理', routePath: '/settings/roles', permission: 'system:role' },
  { key: 'settings.roles.view', parentKey: 'settings.roles', type: 'button', sortOrder: 1, name: '角色-查询', permission: 'system:role:view' },
  { key: 'settings.roles.create', parentKey: 'settings.roles', type: 'button', sortOrder: 2, name: '角色-新建', permission: 'system:role:create' },
  { key: 'settings.roles.update', parentKey: 'settings.roles', type: 'button', sortOrder: 3, name: '角色-修改', permission: 'system:role:update' },
  { key: 'settings.roles.delete', parentKey: 'settings.roles', type: 'button', sortOrder: 4, name: '角色-删除', permission: 'system:role:delete' },

  { key: 'settings.menus', parentKey: 'settings', type: 'menu', icon: 'list-tree', sortOrder: 3, name: '菜单管理', routePath: '/settings/menus', permission: 'system:menu' },
  { key: 'settings.menus.view', parentKey: 'settings.menus', type: 'button', sortOrder: 1, name: '菜单-查询', permission: 'system:menu:view' },
  { key: 'settings.menus.create', parentKey: 'settings.menus', type: 'button', sortOrder: 2, name: '菜单-新建', permission: 'system:menu:create' },
  { key: 'settings.menus.update', parentKey: 'settings.menus', type: 'button', sortOrder: 3, name: '菜单-修改', permission: 'system:menu:update' },
  { key: 'settings.menus.delete', parentKey: 'settings.menus', type: 'button', sortOrder: 4, name: '菜单-删除', permission: 'system:menu:delete' },

  { key: 'settings.dictionaries', parentKey: 'settings', type: 'menu', icon: 'book-text', sortOrder: 4, name: '字典管理', routePath: '/settings/dictionaries', permission: 'system:dictionary:list' },
];

/**
 * 已知的 menuKey 重命名迁移表
 *
 * @remarks
 * - 设计原理：原则上 menuKey 不可改，但发生需要"调整业务键语义"时（例如把笼统的列表 key 收敛为查询 key），
 *   通过白名单显式迁移：保留菜单记录 id 与所有角色绑定，仅原地把 menuKey 从旧值改成新值；
 *   迁移完成后再走正常 SEED_NODES upsert 流程同步其他字段。
 * - 仅处理"旧 key 存在 + 新 key 不存在"的安全场景；若两个 key 同时存在，跳过并报警，避免误覆盖。
 */
const MENU_KEY_RENAMES: ReadonlyArray<{ from: string; to: string }> = [
  // 原因：上一版曾把工作流主菜单 key 收敛为 'workflows.view'；本版重新区分"页面可见"与"查询接口"，
  // 主菜单 key 回退为 'workflows'（保留页面可见语义），同时新增独立的 'workflows.view' 按钮承担查询权限。
  // 已升级过上一版的 DB 中 'workflows.view' 这条主菜单记录会被原地改回 'workflows'，
  // 保留 id 与所有角色绑定，避免管理员误失访问权限；新增的 'workflows.view' 按钮由 SEED_NODES 新建一行。
  { from: 'workflows.view', to: 'workflows' },
];

/**
 * 执行 menuKey 重命名迁移
 *
 * @param ds - 已初始化的数据源
 *
 * @remarks
 * 副作用：可能更新 menus 表中匹配旧 menuKey 的行；不创建、不删除记录；不动 role_menus 关联。
 * 选择"重命名而非新增"是为了保留原 id，使所有已绑定该菜单的角色继续生效。
 */
async function migrateRenamedMenuKeys(ds: DataSource): Promise<void> {
  const repo = ds.getRepository(MenuEntity);
  for (const { from, to } of MENU_KEY_RENAMES) {
    const oldRow = await repo.findOne({ where: { menuKey: from } });
    if (!oldRow) continue;
    const newRow = await repo.findOne({ where: { menuKey: to } });
    if (newRow) {
      // 原因：两个 key 同时存在说明已经执行过迁移或运营手动新建过新 key，不能盲目覆盖
      console.warn(`[seed-menus] 跳过 menuKey 迁移 ${from} → ${to}：新 key 已存在，请手动核对`);
      continue;
    }
    oldRow.menuKey = to;
    await repo.save(oldRow);
    console.log(`[seed-menus] 已迁移 menuKey: ${from} → ${to}`);
  }
}

/**
 * 按 menuKey 查重 upsert 单个节点
 *
 * @param ds - 已初始化的数据源
 * @param parentId - 父节点 ID；顶级传 null
 * @param node - 待写入的种子节点
 * @returns 写入或更新后的菜单 ID
 *
 * @remarks
 * 副作用：可能向 menus 表插入或更新一行；可能删除「与本节点 (parentId, name) 同名但无 menuKey」
 *   的旧版重复记录（仅在已存在 menuKey 节点时清理，避免误删运营手动创建的同名菜单）。
 * 已存在记录的 `permission` 字段**只在为空时回填**，避免覆盖运营在菜单管理中调整过的值。
 *
 * 兼容旧数据：
 * - 旧版 seed-menus 用 (parentId, name) 作为幂等键，写入的内置菜单 menuKey 为空；
 * - 新版以 menuKey 幂等：若 menuKey 查不到，但能按 (parentId, name) 找到无 menuKey 的旧节点，
 *   则原地回填 menuKey 而非新建，避免侧栏与菜单管理出现"双份"。
 */
async function upsertNode(ds: DataSource, parentId: string | null, node: SeedNode): Promise<string> {
  const repo = ds.getRepository(MenuEntity);
  // 原因：以 menuKey 作为业务唯一键判断是否已存在
  const existing = await repo.findOne({ where: { menuKey: node.key } });
  if (existing) {
    // 原因：已升级过的节点旁边可能还残留旧版无 menuKey 的同名记录，需要主动清理避免双份
    await removeLegacyDuplicates(ds, parentId, node.name, existing.id);
    existing.parentId = parentId ?? null;
    existing.type = node.type;
    existing.icon = node.icon ?? null;
    existing.sortOrder = node.sortOrder;
    existing.name = node.name;
    existing.routePath = node.routePath ?? null;
    // 原因：尊重运营在菜单管理中修改过的 permission；只有当 DB 中为空时才用默认值回填
    if (!existing.permission?.trim() && node.permission) {
      existing.permission = node.permission;
    }
    existing.isExternal = false;
    // 原因：按钮节点不出现在侧栏，但仍需作为权限点出现在角色授权树中，因此保持 visibleStatus=show
    existing.visibleStatus = 'show';
    existing.status = 'normal';
    const saved = await repo.save(existing);
    return saved.id;
  }
  // 原因：兼容旧版 seed（无 menuKey）写入的内置菜单，按 (parentId, name) 命中后原地回填 menuKey
  const legacy = await findLegacyByParentName(ds, parentId, node.name);
  if (legacy) {
    legacy.menuKey = node.key;
    legacy.parentId = parentId ?? null;
    legacy.type = node.type;
    legacy.icon = node.icon ?? null;
    legacy.sortOrder = node.sortOrder;
    legacy.name = node.name;
    legacy.routePath = node.routePath ?? null;
    if (!legacy.permission?.trim() && node.permission) legacy.permission = node.permission;
    legacy.isExternal = false;
    legacy.visibleStatus = 'show';
    legacy.status = 'normal';
    const saved = await repo.save(legacy);
    // 原因：旧版 seed 重复运行可能在同一 (parentId, name) 下产生多条无 menuKey 的记录，全部清理保留升级后的这条
    await removeLegacyDuplicates(ds, parentId, node.name, saved.id);
    return saved.id;
  }
  const created = repo.create({
    id: randomUUID(),
    parentId: parentId ?? null,
    menuKey: node.key,
    type: node.type,
    icon: node.icon ?? null,
    sortOrder: node.sortOrder,
    name: node.name,
    isExternal: false,
    routePath: node.routePath ?? null,
    permission: node.permission ?? null,
    visibleStatus: 'show',
    status: 'normal',
  });
  const saved = await repo.save(created);
  return saved.id;
}

/**
 * 在指定 (parentId, name) 下找一条 menuKey 为空的旧版菜单
 *
 * @remarks
 * 副作用：无；仅供 upsertNode 兼容旧数据使用。
 * 选择规则：取 createdAt 最早的一条作为升级目标，更贴近"原始 seed 写入的那条"。
 */
async function findLegacyByParentName(
  ds: DataSource,
  parentId: string | null,
  name: string,
): Promise<MenuEntity | null> {
  const repo = ds.getRepository(MenuEntity);
  return repo.findOne({
    where: { parentId: parentId ?? IsNull(), name, menuKey: IsNull() },
    order: { createdAt: 'ASC' },
  });
}

/**
 * 删除与目标节点 (parentId, name) 同名但 menuKey 为空的旧版重复记录
 *
 * @param ds - 数据源
 * @param parentId - 目标节点的 parentId
 * @param name - 目标节点名称
 * @param keepId - 已经升级好的目标菜单 ID（保留，不删）
 *
 * @remarks
 * 副作用：可能从 menus 表删除若干行；同时由 TypeORM 多对多级联清理 role_menus 中的相关关联。
 * 仅删除 menuKey 为空的同名节点，避免误删运营手动新建的、有 menuKey 的同名菜单。
 */
async function removeLegacyDuplicates(
  ds: DataSource,
  parentId: string | null,
  name: string,
  keepId: string,
): Promise<void> {
  const repo = ds.getRepository(MenuEntity);
  const dups = await repo.find({
    where: { parentId: parentId ?? IsNull(), name, menuKey: IsNull() },
  });
  const removable = dups.filter((row) => row.id !== keepId);
  if (removable.length === 0) return;
  await repo.remove(removable);
  console.log(`[seed-menus] 已清理旧版重复菜单: ${name} × ${removable.length}`);
}

/**
 * 幂等播种菜单数据
 *
 * @param ds - 已初始化的数据源
 *
 * @remarks
 * 副作用：可能写入 menus 表；不会删除已有节点。
 * 升级时也用于回填新增的 `menuKey` 列：旧数据通过 (parentKey + name) 找不到时由 menuKey 直接命中或新增。
 */
export async function seedMenus(ds: DataSource): Promise<void> {
  // 原因：先执行 menuKey 重命名迁移，确保后续按新 key upsert 时能命中已存在记录，保留 id 与角色绑定
  await migrateRenamedMenuKeys(ds);
  // 原因：父节点 ID 是子节点写入的前置依赖，必须按拓扑顺序处理
  const idByKey = new Map<string, string>();
  for (const node of SEED_NODES) {
    const parentId = node.parentKey ? idByKey.get(node.parentKey) ?? null : null;
    if (node.parentKey && !parentId) {
      throw new Error(`父节点 ${node.parentKey} 尚未写入，请检查 SEED_NODES 顺序`);
    }
    const id = await upsertNode(ds, parentId, node);
    idByKey.set(node.key, id);
  }
  // 原因：历史版本可能残留不再对应真实页面的菜单，启动时统一退出展示，保持侧栏与菜单管理一致
  await deactivateObsoleteMenus(ds, SEED_NODES.map((node) => node.key));
  console.log(`[seed-menus] 完成，共处理 ${SEED_NODES.length} 个节点`);
}

/** CLI 入口：连接 DB → seed → 关闭连接 */
async function runCli(): Promise<void> {
  const ds = await createDataSource();
  try {
    await seedMenus(ds);
  } finally {
    await ds.destroy();
  }
}

// 原因：仅当被 node 直接执行时才走 CLI 流程，被 bootstrap 引用时不应自启
const invokedDirectly = (() => {
  try {
    const url = new URL(import.meta.url);
    return process.argv[1] && url.pathname === process.argv[1];
  } catch {
    return false;
  }
})();
if (invokedDirectly) {
  runCli().catch((err) => {
    console.error('[seed-menus] 执行失败:', err);
    process.exit(1);
  });
}
