/**
 * 内置菜单收敛工具 —— 将历史遗留节点退出当前导航集合
 *
 * @remarks
 * - 设计原理：`seedMenus` 负责写入当前版本内置菜单，本模块只负责把白名单之外的历史节点隐藏并停用；
 * - 不直接删除数据，避免误伤角色授权关系和审计排查，同时让侧栏与默认菜单管理视图只保留当前真实菜单。
 *
 * @example
 * await deactivateObsoleteMenus(ds, ['overview', 'workflows.view']);
 */
import type { DataSource } from 'typeorm';
import { MenuEntity } from '../db/entities/menu.entity.js';

/**
 * 停用不在当前内置白名单中的菜单节点
 *
 * @param ds - 已初始化的数据源。
 * @param activeKeys - 当前版本仍然有效的内置 menuKey 列表。
 * @returns Promise<void>，完成后历史节点会被标记为 disabled + hide。
 *
 * @remarks
 * 副作用：会更新 menus 表中不属于当前白名单的历史节点；不会删除记录。
 */
export async function deactivateObsoleteMenus(ds: DataSource, activeKeys: readonly string[]): Promise<void> {
  const repo = ds.getRepository(MenuEntity);
  // 当前版本有效的 menuKey 集合
  const activeKeySet = new Set(activeKeys);
  const rows = await repo.find();
  const obsoleteRows = rows.filter((row) => {
    const key = row.menuKey?.trim();
    if (key && activeKeySet.has(key)) return false;
    // 原因：已经退出展示与授权流的节点无需重复写库，减少启动时无意义更新
    return row.status !== 'disabled' || row.visibleStatus !== 'hide';
  });

  if (obsoleteRows.length === 0) return;
  for (const row of obsoleteRows) {
    row.status = 'disabled';
    row.visibleStatus = 'hide';
  }
  await repo.save(obsoleteRows);
  console.log(`[seed-menus] 已停用历史菜单节点: ${obsoleteRows.length} 个`);
}
