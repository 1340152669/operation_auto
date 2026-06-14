/**
 * 签名 Cookie 工具 —— 用 HMAC 签名防伪造
 *
 * @remarks
 * - 设计原理：
 *   - Cookie 值采用 `value.signature` 格式，server 端验证 signature 才信任 value；
 *   - 不依赖第三方库，直接使用 node:crypto，保持依赖最少；
 *   - 仅服务于会话 sessionId 的传递与解析；不处理 set-cookie 字符串拼装（由 controller 借助 res.cookie/header 自行处理）。
 * - 单职责：sign / unsign 两个纯函数，便于单元测试。
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Cookie 值与签名的分隔符（避免与 base64url 字符冲突） */
const SEPARATOR = '.';

/**
 * 给 Cookie 值附加 HMAC-SHA256 签名
 *
 * @param value - 原始 cookie 值（推荐使用十六进制 sessionId 等无特殊字符值）。
 * @param secret - 服务端签名密钥。
 * @returns 形如 `value.signature` 的签名字符串。
 *
 * @example
 * const cookie = signCookie(sessionId, secret);
 *
 * @remarks
 * 副作用：无。
 */
export function signCookie(value: string, secret: string): string {
  const sig = createHmac('sha256', secret).update(value).digest('hex');
  return `${value}${SEPARATOR}${sig}`;
}

/**
 * 校验签名 Cookie，返回原始值
 *
 * @param signed - 签名后的 cookie 值。
 * @param secret - 服务端签名密钥。
 * @returns 校验通过返回原始 value，否则返回 undefined。
 *
 * @example
 * const sessionId = unsignCookie(req.cookies.sid, secret);
 *
 * @remarks
 * 副作用：无。使用 timingSafeEqual 防御计时攻击。
 */
export function unsignCookie(signed: string, secret: string): string | undefined {
  const idx = signed.lastIndexOf(SEPARATOR);
  if (idx <= 0 || idx === signed.length - 1) return undefined;
  const value = signed.slice(0, idx);
  const sig = signed.slice(idx + 1);
  const expected = createHmac('sha256', secret).update(value).digest('hex');
  // 原因：长度不一致直接失败；timingSafeEqual 要求两侧等长
  if (sig.length !== expected.length) return undefined;
  const ok = timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  return ok ? value : undefined;
}

/**
 * 解析 Cookie 头为键值对 Map
 *
 * @param header - HTTP `Cookie` 请求头原始字符串。
 * @returns 解码后的键值表；不存在或为空时返回空对象。
 *
 * @example
 * const cookies = parseCookieHeader(req.headers.cookie);
 *
 * @remarks
 * 副作用：无。仅做最小解析，不处理 attr（HttpOnly 等只在 Set-Cookie 中出现）。
 */
export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    // 原因：浏览器会自动 URL 编码包含特殊字符的值，解析时统一解码
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

/**
 * 序列化 Set-Cookie 字符串
 *
 * @param name - cookie 名。
 * @param value - cookie 值（已签名）。
 * @param options - 常用属性（HttpOnly/Secure/SameSite/MaxAge/Path）。
 * @returns 标准的 Set-Cookie 头字符串。
 *
 * @example
 * res.setHeader('Set-Cookie', serializeCookie('sid', signed, { httpOnly: true, maxAge: 7*86400 }));
 *
 * @remarks
 * 副作用：无。MaxAge 单位为秒，遵循 RFC 6265。
 */
export function serializeCookie(
  name: string,
  value: string,
  options: { httpOnly?: boolean; secure?: boolean; sameSite?: 'Strict' | 'Lax' | 'None'; maxAge?: number; path?: string } = {},
): string {
  const segments = [`${name}=${encodeURIComponent(value)}`];
  segments.push(`Path=${options.path ?? '/'}`);
  if (options.httpOnly) segments.push('HttpOnly');
  if (options.secure) segments.push('Secure');
  if (options.sameSite) segments.push(`SameSite=${options.sameSite}`);
  if (typeof options.maxAge === 'number') segments.push(`Max-Age=${Math.floor(options.maxAge)}`);
  return segments.join('; ');
}
