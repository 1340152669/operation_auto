/**
 * Engine —— 核心引擎，组合插件注册表与生命周期执行器
 *
 * @remarks
 * - 设计原理：对外提供链式 register/unregister 和异步 run 的统一入口
 * - 内部委托 PluginRegistry 管理插件，委托 LifecycleRunner 调度执行
 * - 每次 run 会创建独立的 ExecutionContext，保证执行隔离
 *
 * @example
 * const engine = new Engine();
 * engine
 *   .register(gitPlugin)
 *   .register(dockerPlugin);
 * const result = await engine.run('my-workflow');
 * console.log(result.success);
 */
import { PluginRegistry } from './plugin-registry.js';
import { LifecycleRunner, type LifecycleResult } from './lifecycle-runner.js';
import { createContext, type ContextOptions } from './execution-context.js';
import type { Plugin } from '@operation-auto/plugin-sdk';

/** 单次引擎运行选项 */
export interface EngineRunOptions extends Partial<ContextOptions> {
  /** 本次需要执行的插件名称顺序，未传时执行全部已注册插件 */
  pluginNames?: string[];
}

export class Engine {
  public readonly registry = new PluginRegistry();
  private readonly runner = new LifecycleRunner();

  /** 注册插件（链式） */
  register(plugin: import('@operation-auto/plugin-sdk').Plugin): this {
    this.registry.register(plugin);
    return this;
  }

  /** 注销插件（链式） */
  unregister(name: string): this {
    this.registry.unregister(name);
    return this;
  }

  /**
   * 执行一次完整的部署流程
   *
   * @param workflowName - 工作流名称（用于日志和上下文标识）
   * @param options - 可选的上下文覆盖项和插件执行顺序
   * @returns 各阶段执行结果
   *
   * @example
   * const result = await engine.run('deploy-my-app', { pluginNames: ['git', 'docker'], env: { BRANCH: 'main' } });
   */
  async run(workflowName: string, options?: EngineRunOptions): Promise<LifecycleResult> {
    const ctx = createContext({
      workflowName,
      ...options,
      env: { ...options?.env },
    });
    const plugins = this.resolvePlugins(options?.pluginNames);
    return this.runner.runAll(plugins, ctx);
  }

  /**
   * 解析本次需要执行的插件列表
   *
   * @param pluginNames - 用户配置的插件名称顺序；未传时返回注册表全量顺序。
   * @returns 按输入顺序排列的插件实例。
   *
   * @example
   * const plugins = this.resolvePlugins(['git', 'docker']);
   *
   * @remarks
   * 副作用：无。未知插件直接抛错，避免执行链静默跳过用户配置。
   */
  private resolvePlugins(pluginNames?: string[]): Plugin[] {
    if (!pluginNames) {
      // 原因：保持旧调用方式兼容，未显式选择插件时使用注册顺序。
      return this.registry.getAll();
    }
    return pluginNames.map(name => {
      const plugin = this.registry.get(name);
      if (!plugin) {
        // 原因：插件选择来自工作流配置，未知名称应阻止执行而不是降级。
        throw new Error(`插件未注册: ${name}`);
      }
      return plugin;
    });
  }

  /** 当前注册的插件数量 */
  get pluginCount(): number {
    return this.registry.size;
  }
}
