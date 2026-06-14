/**
 * AuthContext —— 全局登录状态、菜单与权限编码
 *
 * @remarks
 * - 设计原理：
 *   - 单一真相：登录响应与 /auth/me 都返回完整的 AuthProfile（user + roles + permissions + menus），
 *     全局只维护这一份状态，避免散落到多个 hook；
 *   - 应用启动时调用 fetchProfile 探测会话状态：成功即登录态，401 走匿名态；
 *   - 登录与退出方法包装 API 调用并同步更新状态；主动退出会标记 loggingOut，避免守卫写入 redirect；
 *     前端首次取到 401 后由路由守卫跳转 /login。
 * - 单职责：只暴露状态与三个动作（refresh / login / logout），权限判定由 usePermission Hook 负责。
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  fetchProfile,
  login as loginApi,
  logout as logoutApi,
  type AuthProfile,
  type LoginPayload,
} from '@/api/auth';

/** 全局认证上下文值 */
interface AuthContextValue {
  /** 是否仍在初始化（首次探测会话状态） */
  initializing: boolean;
  /** 当前 profile；未登录时为 null */
  profile: AuthProfile | null;
  /** 是否正在主动退出，用于区分会话过期与用户点击退出 */
  loggingOut: boolean;
  /** 提交登录 */
  login: (payload: LoginPayload) => Promise<AuthProfile>;
  /** 退出登录 */
  logout: () => Promise<void>;
  /** 重新拉取 profile（角色/菜单调整后用） */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * AuthProvider —— 注入登录状态
 *
 * @remarks
 * 副作用：挂载时主动调用 /auth/me 探测会话；登录/退出会更新本地状态。
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchProfile()
      .then((p) => {
        if (!cancelled) setProfile(p);
      })
      // 原因：未登录返回 401，归一化为 null 即可，不让错误冒泡
      .catch(() => {
        if (!cancelled) setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      initializing,
      profile,
      loggingOut,
      async login(payload) {
        const next = await loginApi(payload);
        setLoggingOut(false);
        setProfile(next);
        return next;
      },
      async logout() {
        setLoggingOut(true);
        try {
          await logoutApi();
        } finally {
          // 原因：无论后端是否成功销毁会话，都要重置前端态，避免残留菜单与权限
          setProfile(null);
        }
      },
      async refresh() {
        const next = await fetchProfile();
        setProfile(next);
      },
    }),
    [initializing, profile, loggingOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** 读取认证上下文，未挂载 Provider 时抛错避免静默失败 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内部使用');
  return ctx;
}
