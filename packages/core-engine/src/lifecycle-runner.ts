/**
 * 生命周期执行器 —— 按插件顺序调度 prepare → execute → cleanup
 *
 * @remarks
 * - 设计原理：将"执行顺序编排"从 Engine 中分离，职责单一，便于测试失败回滚路径
 * - 线性执行：每个插件 prepare 成功后立即 execute，避免后续插件依赖的产物尚未生成
 * - 失败策略：任一插件 execute 失败时，对已成功 execute 的插件逆序调用 rollback
 */
import type { Plugin, ExecutionContext, PluginResult } from '@operation-auto/plugin-sdk';

/** 生命周期执行结果的汇总 */
export interface LifecycleResult {
  /** 每个阶段各插件的结果快照 */
  prepare: PluginResult[];
  execute: PluginResult[];
  rollback: PluginResult[];
  cleanup: PluginResult[];
  /** 整体是否成功（prepare 与 execute 阶段均无 failure） */
  success: boolean;
}

export class LifecycleRunner {
  /**
   * 对一组插件顺序执行完整生命周期
   *
   * @param plugins - 按执行顺序排列的插件列表
   * @param ctx - 执行上下文
   * @returns 各阶段执行结果汇总
   *
   * @example
   * const result = await runner.runAll([gitPlugin, dockerPlugin], ctx);
   * console.log(result.success); // true / false
   */
  async runAll(plugins: Plugin[], ctx: ExecutionContext): Promise<LifecycleResult> {
    // 存放各阶段结果
    const prepare: PluginResult[] = [];
    const execute: PluginResult[] = [];
    const rollback: PluginResult[] = [];
    const cleanup: PluginResult[] = [];

    // 记录哪些插件已成功执行 execute（用于回滚定位）
    const executedPlugins: Plugin[] = [];

    // ---- 阶段 1: 按插件顺序 prepare + execute ----
    for (const plugin of plugins) {
      const prepareResult = await this.safeRun(plugin, 'prepare', ctx);
      prepare.push(prepareResult);
      if (prepareResult.status === 'failure') {
        // 原因：后续插件的 prepare 可能依赖前序插件 execute 产物，失败时需回滚已执行插件。
        const rbResults = await this.rollbackAll(executedPlugins, ctx);
        rollback.push(...rbResults);
        return { prepare, execute, rollback, cleanup, success: false };
      }

      const executeResult = await this.safeRun(plugin, 'execute', ctx);
      execute.push(executeResult);
      if (executeResult.status === 'failure') {
        // 原因：execute 失败时触发回滚
        const rbResults = await this.rollbackAll(executedPlugins, ctx);
        rollback.push(...rbResults);
        return { prepare, execute, rollback, cleanup, success: false };
      }
      executedPlugins.push(plugin);
    }

    // ---- 阶段 2: cleanup ----
    for (const plugin of plugins) {
      const result = await this.safeRun(plugin, 'cleanup', ctx);
      cleanup.push(result);
    }

    return { prepare, execute, rollback, cleanup, success: true };
  }

  /**
   * 对已执行插件逆序回滚
   *
   * @param plugins - 已成功执行 execute 的插件列表（按执行顺序）
   * @param ctx - 执行上下文
   */
  private async rollbackAll(plugins: Plugin[], ctx: ExecutionContext): Promise<PluginResult[]> {
    const results: PluginResult[] = [];
    // 原因：逆序回滚保证后执行的插件先清理其副作用
    for (let i = plugins.length - 1; i >= 0; i--) {
      const result = await this.safeRun(plugins[i], 'rollback', ctx);
      results.push(result);
    }
    return results;
  }

  /**
   * 安全执行插件的某个生命周期方法
   * 捕获抛出的异常并转为 PluginResult
   */
  private async safeRun(plugin: Plugin, stage: string, ctx: ExecutionContext): Promise<PluginResult> {
    try {
      await this.writeLog(ctx, `[${plugin.meta.name}] ${stage} 开始`);
      let result: PluginResult;
      switch (stage) {
        case 'prepare':
          result = await plugin.prepare(ctx);
          break;
        case 'execute':
          result = await plugin.execute(ctx);
          break;
        case 'rollback':
          result = plugin.rollback ? await plugin.rollback(ctx) : { status: 'skipped', message: `${plugin.meta.name} 未实现 rollback` };
          break;
        case 'cleanup':
          result = plugin.cleanup ? await plugin.cleanup(ctx) : { status: 'skipped', message: `${plugin.meta.name} 未实现 cleanup` };
          break;
        default:
          result = { status: 'failure', message: `未知阶段: ${stage}` };
      }
      await this.writeLog(ctx, `[${plugin.meta.name}] ${stage} ${result.status}: ${result.message}`);
      return result;
    } catch (e) {
      // 原因：防止插件抛异常导致整个执行链中断，统一转为 failure 结果
      const msg = e instanceof Error ? e.message : String(e);
      const result = { status: 'failure' as const, message: `插件 ${plugin.meta.name} 在 ${stage} 阶段抛出异常: ${msg}` };
      await this.writeLog(ctx, `[${plugin.meta.name}] ${stage} failure: ${result.message}`);
      return result;
    }
  }

  /**
   * 写入生命周期日志
   *
   * @param ctx - 当前执行上下文，可能包含 API 层注入的日志回调。
   * @param line - 已格式化的阶段日志内容。
   * @returns 日志写入完成后的 Promise。
   *
   * @example
   * await this.writeLog(ctx, '[git] execute 开始');
   *
   * @remarks
   * 副作用：当 ctx.log 存在时会写入外部执行记录；日志失败不应中断插件执行。
   */
  private async writeLog(ctx: ExecutionContext, line: string): Promise<void> {
    try {
      await ctx.log?.(`[${new Date().toISOString()}] ${line}`);
    } catch {
      // 原因：日志通道不可用时不能影响部署主流程，避免记录失败扩大为执行失败。
    }
  }
}
