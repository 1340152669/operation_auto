/**
 * Login —— 登录页
 *
 * @remarks
 * - 设计原理：
 *   - 单卡片布局：用户名 / 密码 / 登录按钮 + 错误提示；不引入复杂表单库，最小依赖；
 *   - 使用 useAuth().login 触发登录；登录后回跳目标按以下优先级选择：
 *     1) 地址栏 `?redirect=` 查询参数（401 自动跳转 / RequireAuth 守卫写入，刷新可保留）；
 *     2) 当前用户菜单树中首个可访问菜单 `routePath`；
 *     3) 兜底 `/`。
 *   - 已登录用户访问 /login 直接按上述优先级跳走，避免回退到登录页；
 *   - 提交时按钮禁用，避免重复请求。
 */
import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { pickPostLoginPath, readRedirect } from '@/lib/auth-redirect';
import type { Menu } from '@/api/menus';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, initializing, login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 原因：避免已登录用户停留在登录页
  useEffect(() => {
    if (!initializing && profile) {
      navigate(resolveRedirect(location.search, profile.menus), { replace: true });
    }
  }, [initializing, profile, navigate, location.search]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const next = await login({ username: username.trim(), password });
      navigate(resolveRedirect(location.search, next.menus), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <CardTitle className="text-2xl font-semibold">Operation Auto</CardTitle>
          <CardDescription>请输入账号信息登录运维仪表盘</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit} autoComplete="on">
            <div className="space-y-2">
              <Label htmlFor="login-username">用户名</Label>
              <Input
                id="login-username"
                name="username"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="login-password">密码</Label>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
              />
            </div>
            {/* 错误提示：使用 destructive 颜色与表单分离，便于持续可见 */}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? '登录中…' : '登录'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * 解析登录后目标路径，保证地址栏 redirect 优先
 *
 * @param search - 当前地址栏查询字符串，允许传入带 `?` 的原始 search
 * @param menus - 当前登录用户可访问菜单树，用于无 redirect 时选择默认落点
 * @returns 登录成功或已登录访问登录页时应跳转的站内路径
 *
 * @example
 * const target = resolveRedirect(location.search, profile.menus);
 *
 * @remarks
 * 副作用：无。仅信任地址栏 `?redirect=`，不再读取 React Router state，避免隐藏状态覆盖首个可访问菜单。
 */
function resolveRedirect(search: string, menus: Menu[] | undefined): string {
  const fromQuery = readRedirect(search);
  // 原因：显式 redirect 来自地址栏，可刷新保留，应优先于用户菜单默认落点
  if (fromQuery) return fromQuery;
  return pickPostLoginPath(undefined, menus);
}
