/**
 * 404 页 —— 路由兜底
 *
 * 设计原理：
 * - 提供清晰的错误说明 + 返回首页入口，避免用户卡死
 * - 返回链接基于 shadcn-ui Button(asChild) 渲染为 <a>，与全站按钮视觉统一
 */
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <div className="text-5xl font-semibold tracking-tight">404</div>
      <p className="text-sm text-muted-foreground">页面不存在或已被移除。</p>
      <Button asChild variant="link">
        <Link to="/">返回首页</Link>
      </Button>
    </div>
  );
}
