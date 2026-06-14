/**
 * SettingPlaceholder —— 系统设置二级页面占位
 *
 * 设计原理：
 * - 多个二级页面共享同一外观，复用减少重复
 * - 仅展示标题与说明，避免在功能未实现时出现空白页
 * 参数：
 *   - title：页面标题（来自菜单 label）
 *   - description：可选副标题，缺省时使用通用文案
 * 使用示例：
 *   <SettingPlaceholder title="用户管理" />
 */
interface SettingPlaceholderProps {
  /** 页面标题 */
  title: string;
  /** 副标题文案 */
  description?: string;
}

export function SettingPlaceholder({ title, description }: SettingPlaceholderProps) {
  return (
    <div className="space-y-2">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="text-sm text-muted-foreground">
        {description ?? '该模块尚未实现，敬请期待。'}
      </p>
    </div>
  );
}
