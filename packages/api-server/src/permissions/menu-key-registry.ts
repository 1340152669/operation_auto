/**
 * 菜单业务键注册表 —— menuKey → permission 的运行时映射缓存
 *
 * @remarks
 * - 设计原理：
 *   - 后端控制器与中间件通过 `menuKey`（不可改的代码侧锚点）声明所需权限，
 *     运行时通过本注册表解析为 `menu.permission`（运营可改的权限编码字符串）
 *     再交由 `hasPermission` 判定；
 *   - 进程级缓存：启动时 `refresh()` 一次，菜单 CRUD（create/update/delete）后再 `refresh()`，
 *     单请求路径走内存读取，避免每次校验都查库；
 *   - 不缓存空 permission：menuKey 对应的菜单若 permission 为空字符串/undefined，
 *     仍登记到映射中，运行时返回 undefined，由 `requireMenuPermission` 决定如何兜底。
 * - SOLID：
 *   - 单一职责：只承担映射缓存与失效；不做权限判定，也不持久化；
 *   - 依赖反转：通过构造函数注入 `MenuRepository.listAll()` 抽象，便于测试时替换。
 *
 * @example
 * const registry = new MenuKeyRegistry(() => menuRepo.listAll());
 * await registry.refresh();
 * const code = registry.resolve('workflow.create'); // 'system:workflow:create' 或 undefined
 */
import type { Menu } from '../models/menu.js';

/** 通过 menuKey 获取当前 permission 字符串的查询函数 */
export type ResolveMenuPermission = (menuKey: string) => string | undefined;

/** 菜单数据加载器（避免直接依赖具体仓库类型） */
export type MenuLoader = () => Promise<Menu[]>;

export class MenuKeyRegistry {
  /** 内部映射：menuKey → 当前 permission（去掉空白后） */
  private mapping = new Map<string, string>();

  /** 初次或菜单变更后是否已加载 */
  private loaded = false;

  /**
   * 构造注册表
   *
   * @param load - 菜单数据加载函数，通常传 `() => menuRepo.listAll()`
   * @returns 注册表实例
   *
   * @remarks 副作用：无；构造时不主动加载，调用方启动阶段显式 `await refresh()`。
   */
  constructor(private readonly load: MenuLoader) {}

  /**
   * 重新加载映射
   *
   * @remarks
   * 副作用：替换内部 mapping。应在以下时机调用：
   * 1) 服务启动 bootstrap；2) 菜单 create/update/delete 成功之后。
   */
  async refresh(): Promise<void> {
    const menus = await this.load();
    const next = new Map<string, string>();
    for (const menu of menus) {
      const key = menu.menuKey?.trim();
      if (!key) continue;
      const code = menu.permission?.trim();
      // 原因：保留空 permission 的 menuKey 让 resolve 返回 undefined，避免被静默跳过
      if (code) next.set(key, code);
    }
    this.mapping = next;
    this.loaded = true;
  }

  /**
   * 解析 menuKey → 当前 permission
   *
   * @param menuKey - 菜单业务键
   * @returns 对应的 permission 字符串；无 permission 或 menuKey 不存在时返回 undefined
   *
   * @remarks 副作用：无；首次访问前必须先 `refresh()`，否则永远返回 undefined。
   */
  resolve(menuKey: string): string | undefined {
    return this.mapping.get(menuKey);
  }

  /** 是否完成首次加载，便于运行时自检 */
  isLoaded(): boolean {
    return this.loaded;
  }

  /** 当前快照大小（含按钮节点），便于打日志诊断 */
  size(): number {
    return this.mapping.size;
  }
}
