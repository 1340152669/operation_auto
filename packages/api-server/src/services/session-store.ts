/**
 * 内存会话表 —— 维护 sessionId → userId 的映射
 *
 * @remarks
 * - 设计原理：
 *   - 简单直接的 Map 存储，进程重启即失效，符合 MVP 阶段最小化原则；
 *   - 支持过期时间（TTL）惰性清理：访问时判断过期才删除，无需后台定时器；
 *   - 仅保存 userId，不缓存权限/菜单，登录后每次 /me 都从数据库重新组装，避免授权变更滞后；
 *   - 默认 TTL 为 7 天，可通过 SESSION_TTL_MS 调整。
 * - 单职责：只负责 sessionId 的创建、查询、销毁；不掺杂 cookie 序列化与签名。
 */
import { randomBytes } from 'node:crypto';

/** 单条会话记录 */
interface SessionRecord {
  /** 关联的用户 ID */
  userId: string;
  /** 过期时间戳（毫秒） */
  expiresAt: number;
}

export interface SessionStore {
  /** 创建会话并返回随机 sessionId */
  create(userId: string): string;
  /** 查询会话对应的用户 ID；过期或不存在返回 undefined */
  resolve(sessionId: string): string | undefined;
  /** 销毁单个会话；用于退出登录 */
  destroy(sessionId: string): void;
  /** 销毁某用户的所有会话；用于密码变更等场景的延伸接入 */
  destroyByUser(userId: string): void;
}

/** 默认会话有效期：7 天 */
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 创建内存版会话存储
 *
 * @param ttlMs - 会话有效期（毫秒），默认 7 天。
 * @returns SessionStore 实例。
 *
 * @example
 * const sessions = createMemorySessionStore();
 *
 * @remarks
 * 副作用：维护内部 Map，进程重启全部失效。
 */
export function createMemorySessionStore(ttlMs: number = DEFAULT_TTL_MS): SessionStore {
  const store = new Map<string, SessionRecord>();

  return {
    create(userId) {
      // 原因：32 字节随机数 hex 输出 64 字符，碰撞概率可忽略
      const sessionId = randomBytes(32).toString('hex');
      store.set(sessionId, { userId, expiresAt: Date.now() + ttlMs });
      return sessionId;
    },
    resolve(sessionId) {
      const record = store.get(sessionId);
      if (!record) return undefined;
      if (record.expiresAt <= Date.now()) {
        // 原因：惰性清理过期会话，避免后台定时器
        store.delete(sessionId);
        return undefined;
      }
      return record.userId;
    },
    destroy(sessionId) {
      store.delete(sessionId);
    },
    destroyByUser(userId) {
      for (const [sid, rec] of store.entries()) {
        if (rec.userId === userId) store.delete(sid);
      }
    },
  };
}
