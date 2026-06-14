/**
 * 插件执行错误 —— 封装失败的插件调用
 *
 * @remarks
 * - 设计原理：区分"插件返回 failure（业务错误）"与"运行时抛出异常（系统错误）"
 * - 此 Error 子类用于包装系统级异常，例如命令无法执行、上下文无效等
 * - 插件业务逻辑应通过 PluginResult.status === 'failure' 表示，而非抛 Error
 *
 * @example
 * try {
 *   await plugin.execute(ctx);
 * } catch (e) {
 *   throw new PluginExecutionError('DOCKER_NOT_FOUND', 'Docker 守护进程未运行', e);
 * }
 */
export class PluginExecutionError extends Error {
  /** 错误标识码 */
  public readonly code: string;
  /** 原始异常引用 */
  public readonly cause?: unknown;

  constructor(code: string, message: string, cause?: unknown) {
    super(`[${code}] ${message}`);
    this.name = 'PluginExecutionError';
    this.code = code;
    this.cause = cause;
  }
}
