/**
 * 认证 Controller —— 登录 / 退出 / 当前会话
 *
 * @remarks
 * - 设计原理：
 *   - 三个端点：POST /auth/login、POST /auth/logout、GET /auth/me；
 *   - 登录成功通过 Set-Cookie 写入签名 sessionId，HttpOnly + SameSite=Lax，禁止前端 JS 读写；
 *   - 退出时同时销毁会话与清除 cookie；幂等设计，便于前端在拿到 401 时也能调用一次。
 * - 单职责：解析请求、调用 AuthService、组织响应；不承载校验/聚合逻辑。
 */
import { Router, type Request, type Response } from 'express';
import type { AuthService } from '../services/auth-service.js';
import { serializeCookie, signCookie } from '../services/cookie.js';
import { SESSION_COOKIE_NAME, readAuthState } from '../middlewares/auth.js';

/** Cookie 默认 Max-Age：7 天（与 SessionStore 默认 TTL 对齐） */
const COOKIE_MAX_AGE_SEC = 7 * 24 * 60 * 60;

/**
 * 创建认证 Controller
 *
 * @param service - 认证业务服务。
 * @param secret - 用于签名 sessionId 的密钥。
 * @returns Express Router。
 */
export function createAuthController(service: AuthService, secret: string): Router {
  const router = Router();

  /** POST /api/auth/login —— 登录 */
  router.post('/auth/login', async (req: Request, res: Response) => {
    try {
      const { sessionId, profile } = await service.login({
        username: typeof req.body?.username === 'string' ? req.body.username : '',
        password: typeof req.body?.password === 'string' ? req.body.password : '',
      });
      // 原因：HttpOnly 防 XSS 偷取，SameSite=Lax 防 CSRF；secure 由部署侧通过反向代理决定
      res.setHeader(
        'Set-Cookie',
        serializeCookie(SESSION_COOKIE_NAME, signCookie(sessionId, secret), {
          httpOnly: true,
          sameSite: 'Lax',
          maxAge: COOKIE_MAX_AGE_SEC,
          path: '/',
        }),
      );
      res.json({ success: true, data: profile });
    } catch (e) {
      res.status(401).json({ success: false, error: errorMessage(e) });
    }
  });

  /** POST /api/auth/logout —— 退出登录 */
  router.post('/auth/logout', (req: Request, res: Response) => {
    const { sessionId } = readAuthState(req);
    if (sessionId) service.logout(sessionId);
    // 原因：以 Max-Age=0 立即过期，并保持其它属性一致，浏览器才会删除该 cookie
    res.setHeader(
      'Set-Cookie',
      serializeCookie(SESSION_COOKIE_NAME, '', { httpOnly: true, sameSite: 'Lax', maxAge: 0, path: '/' }),
    );
    res.json({ success: true });
  });

  /** GET /api/auth/me —— 获取当前会话 profile */
  router.get('/auth/me', async (req: Request, res: Response) => {
    const { userId } = readAuthState(req);
    if (!userId) {
      // 原因：与 requireAuth 行为一致；前端首次加载时凭此判断是否需要跳登录
      res.status(401).json({ success: false, error: '未登录或会话已过期' });
      return;
    }
    const profile = await service.loadProfile(userId);
    if (!profile) {
      res.status(401).json({ success: false, error: '账号已停用或不存在' });
      return;
    }
    res.json({ success: true, data: profile });
  });

  return router;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
