/**
 * 菜单 Service —— 菜单 CRUD 与树形编排
 *
 * @remarks
 * - 设计原理：Service 负责业务校验和树结构保护，Repository 仅处理持久化。
 * - 删除存在子节点的菜单会被拒绝，避免产生孤儿节点。
 */
import type { CreateMenuRequest, Menu, MenuListQuery, MenuStatus, MenuType, MenuVisibleStatus, UpdateMenuRequest } from '../models/menu.js';
import { TypeOrmMenuRepository } from '../repositories/menu-repository.js';

export class MenuService {
  /**
   * 构造菜单服务
   *
   * @param menuRepo - 菜单持久化仓库。
   * @returns 菜单服务实例。
   *
   * @example
   * const service = new MenuService(menuRepo);
   *
   * @remarks
   * 副作用：无。
   */
  constructor(private readonly menuRepo: TypeOrmMenuRepository) {}

  /**
   * 查询菜单树并按调用场景过滤权限节点
   *
   * @param query - 菜单筛选条件；includeButtons=false 时只返回目录和菜单。
   * @returns 树状菜单集合，筛选命中时会补齐祖先节点。
   *
   * @example
   * await service.listMenus({ status: 'normal', includeButtons: false });
   *
   * @remarks
   * 副作用：无；仅组合 Repository 查询结果。
   */
  async listMenus(query: MenuListQuery): Promise<Menu[]> {
    const allMenus = applyListScope(await this.menuRepo.listAll(), query);
    if (!query.name?.trim() && !query.status) return buildTree(allMenus);
    const matched = applyListScope(await this.menuRepo.list(query), query);
    return buildTree(includeAncestors(allMenus, matched));
  }

  async createMenu(req: CreateMenuRequest): Promise<Menu> {
    await this.validateRequest(req);
    await this.validateMenuKeyUnique(req.menuKey);
    return this.menuRepo.create(req);
  }

  async updateMenu(id: string, req: UpdateMenuRequest): Promise<Menu> {
    const existing = await this.menuRepo.findById(id);
    if (!existing) throw new Error(`菜单 ${id} 不存在`);
    // 原因：menuKey 是代码侧稳定标识，禁止运营在更新接口中改动，前端表单也应将其设为只读
    if (req.menuKey !== undefined && req.menuKey.trim() !== existing.menuKey) {
      throw new Error('菜单业务键 (menuKey) 创建后不可修改');
    }
    const merged: CreateMenuRequest = { ...existing, ...req, menuKey: existing.menuKey };
    await this.validateRequest(merged, id);
    const updated = await this.menuRepo.update(id, req);
    return updated!;
  }

  async deleteMenu(id: string): Promise<boolean> {
    const allMenus = await this.menuRepo.listAll();
    if (allMenus.some((menu) => menu.parentId === id)) {
      // 原因：树节点仍有子级时删除会破坏导航和权限层级。
      throw new Error('存在子菜单，不能删除');
    }
    return this.menuRepo.delete(id);
  }

  private async validateRequest(req: CreateMenuRequest, currentId?: string): Promise<void> {
    if (!req.name?.trim()) throw new Error('菜单名称不能为空');
    if (!req.menuKey?.trim()) throw new Error('菜单业务键 (menuKey) 不能为空');
    if (!/^[a-z][a-z0-9._-]*$/i.test(req.menuKey.trim())) {
      // 原因：menuKey 会被代码引用并出现在 URL/JSON 中，限制为字母数字加 . _ -，避免与运行时拼接冲突
      throw new Error('菜单业务键 (menuKey) 只能使用字母、数字、点、下划线、横线，且必须字母开头');
    }
    if (!isMenuType(req.type)) throw new Error('菜单类型必须是目录、菜单或按钮');
    if (!Number.isInteger(req.sortOrder) || req.sortOrder < 0) throw new Error('显示排序必须是非负整数');
    if (req.visibleStatus && !isVisibleStatus(req.visibleStatus)) throw new Error('显示状态必须是 show 或 hide');
    if (req.status && !isMenuStatus(req.status)) throw new Error('菜单状态必须是 normal 或 disabled');
    if (req.type !== 'button' && !req.routePath?.trim()) {
      // 原因：目录和菜单需要路由地址参与导航或外链跳转。
      throw new Error('目录和菜单的路由地址不能为空');
    }
    if (req.type === 'button' && !req.permission?.trim()) {
      // 原因：按钮节点不参与路由展示，权限字符是其主要业务标识。
      throw new Error('按钮的权限字符不能为空');
    }
    await this.validateParent(req.parentId, req.type, currentId);
  }

  private async validateParent(parentId: string | null | undefined, type: MenuType, currentId?: string): Promise<void> {
    if (!parentId) return;
    if (parentId === currentId) throw new Error('上级菜单不能选择自身');
    const parent = await this.menuRepo.findById(parentId);
    if (!parent) throw new Error('上级菜单不存在');
    if (parent.type === 'button') {
      // 原因：按钮是叶子节点，不能继续承载子级。
      throw new Error('按钮不能作为上级菜单');
    }
    if (type !== 'button' && await this.isDescendant(parentId, currentId)) throw new Error('上级菜单不能选择自己的子级');
  }

  private async isDescendant(candidateParentId: string, currentId?: string): Promise<boolean> {
    if (!currentId) return false;
    const allMenus = await this.menuRepo.listAll();
    const queue = allMenus.filter((menu) => menu.parentId === currentId);
    while (queue.length > 0) {
      const next = queue.shift()!;
      if (next.id === candidateParentId) return true;
      queue.push(...allMenus.filter((menu) => menu.parentId === next.id));
    }
    return false;
  }

  /** 校验 menuKey 全局唯一（仅创建时调用；更新接口已禁止修改 menuKey） */
  private async validateMenuKeyUnique(menuKey: string): Promise<void> {
    const existing = await this.menuRepo.findByMenuKey(menuKey.trim());
    if (existing) throw new Error(`菜单业务键 (menuKey) 已存在: ${menuKey}`);
  }
}

function buildTree(items: Menu[]): Menu[] {
  const nodes = new Map(items.map((item) => [item.id, { ...item, children: [] as Menu[] }]));
  const roots: Menu[] = [];
  nodes.forEach((node) => {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children!.push(node);
    else roots.push(node);
  });
  return sortTree(roots);
}

function sortTree(items: Menu[]): Menu[] {
  return items
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'zh-CN'))
    .map((item) => ({ ...item, children: item.children && item.children.length > 0 ? sortTree(item.children) : undefined }));
}

function includeAncestors(allMenus: Menu[], matched: Menu[]): Menu[] {
  const byId = new Map(allMenus.map((menu) => [menu.id, menu]));
  const picked = new Map<string, Menu>();
  matched.forEach((menu) => {
    let current: Menu | undefined = menu;
    while (current) {
      picked.set(current.id, current);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  });
  return Array.from(picked.values());
}

function applyListScope(items: Menu[], query: MenuListQuery): Menu[] {
  if (query.includeButtons !== false) return items;
  return items.filter((item) => item.type !== 'button');
}

function isMenuType(value: string): value is MenuType {
  return ['directory', 'menu', 'button'].includes(value);
}

function isVisibleStatus(value: string): value is MenuVisibleStatus {
  return ['show', 'hide'].includes(value);
}

function isMenuStatus(value: string): value is MenuStatus {
  return ['normal', 'disabled'].includes(value);
}
