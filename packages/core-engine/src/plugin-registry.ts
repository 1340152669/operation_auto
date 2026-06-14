/**
 * 插件注册表 —— 管理插件的注册、注销和查找
 *
 * @remarks
 * - 设计原理：将插件集合从引擎执行逻辑中分离，支持按名称快速查找
 * - 线程安全：当前为单线程模型，后续可加锁支持并发
 * - 注册重复名称时，后注册的覆盖先注册的
 */
import type { Plugin } from '@operation-auto/plugin-sdk';

export class PluginRegistry {
  /** 内部插件映射表，key 为插件名称 */
  private readonly _plugins = new Map<string, Plugin>();

  /**
   * 注册一个插件
   *
   * @param plugin - 实现了 Plugin 接口的实例
   * @returns this（支持链式调用）
   *
   * @example
   * registry.register(gitPlugin).register(dockerPlugin);
   */
  register(plugin: Plugin): this {
    this._plugins.set(plugin.meta.name, plugin);
    return this;
  }

  /**
   * 注销一个插件
   *
   * @param name - 插件名称
   * @returns this（支持链式调用）
   */
  unregister(name: string): this {
    this._plugins.delete(name);
    return this;
  }

  /**
   * 按名称获取插件实例
   *
   * @param name - 插件名称
   * @returns 插件实例，未注册时返回 undefined
   */
  get(name: string): Plugin | undefined {
    return this._plugins.get(name);
  }

  /**
   * 返回当前注册的所有插件名称列表
   */
  list(): string[] {
    return Array.from(this._plugins.keys());
  }

  /**
   * 返回当前注册的所有插件实例
   */
  getAll(): Plugin[] {
    return Array.from(this._plugins.values());
  }

  /**
   * 清空注册表
   */
  clear(): void {
    this._plugins.clear();
  }

  /** 当前注册的插件数量 */
  get size(): number {
    return this._plugins.size;
  }
}
