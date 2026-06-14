/**
 * 菜单图标清单
 *
 * @remarks
 * - 设计原理：基于 `lucide-react/dynamicIconImports` 动态导入全量图标，避免一次性打包 1500+ 图标。
 * - value 使用 lucide 官方 kebab-case 名称，便于后端持久化与 UI 搜索。
 * - 渲染由 {@link LazyMenuIcon} 按需懒加载并缓存，未加载完成时显示占位元素。
 */
import { lazy, Suspense, type ComponentType } from 'react';
import dynamicIconImports from 'lucide-react/dynamicIconImports';
import { Settings, type LucideProps } from 'lucide-react';

/** 全部菜单图标的 kebab-case 名称（持久化与展示一致） */
export const MENU_ICON_NAMES: string[] = Object.keys(dynamicIconImports).sort();

/** 同步降级图标：用于无可用图标或加载失败时占位，避免布局抖动 */
const FALLBACK_ICON = Settings;

/** 懒加载组件缓存：同一图标只创建一次 lazy 组件，避免重复触发 import */
const lazyIconCache = new Map<string, ComponentType<LucideProps>>();

/**
 * 获取指定名称的懒加载图标组件
 *
 * @param name - lucide 官方 kebab-case 名称
 * @returns 可在 <Suspense> 内使用的图标组件；非法名称返回 null
 *
 * @example
 * ```tsx
 * const Icon = getLazyIcon('settings');
 * Icon && <Suspense fallback={<span className="h-4 w-4" />}><Icon className="h-4 w-4" /></Suspense>
 * ```
 */
function getLazyIcon(name: string): ComponentType<LucideProps> | null {
  if (!(name in dynamicIconImports)) return null;
  const cached = lazyIconCache.get(name);
  if (cached) return cached;
  const importer = dynamicIconImports[name as keyof typeof dynamicIconImports];
  const component = lazy(async () => importer()) as unknown as ComponentType<LucideProps>;
  lazyIconCache.set(name, component);
  return component;
}

/** LazyMenuIcon 组件属性 */
interface LazyMenuIconProps extends LucideProps {
  /** 图标 kebab-case 名称；为空时渲染占位元素 */
  name?: string;
  /** 加载未完成时的占位 className，保持图标尺寸稳定 */
  fallbackClassName?: string;
}

/**
 * LazyMenuIcon —— 按需异步加载并渲染单个 lucide 图标
 *
 * @remarks
 * - 设计原理：列表/选择器渲染当前可见图标即可，避免一次性导入全量 1500+ 图标膨胀 bundle。
 * - 加载期间用占位元素维持布局，失败时降级为 {@link FALLBACK_ICON}。
 *
 * @param props - {@link LazyMenuIconProps}，`name` 控制具体图标，`className` 透传给 SVG
 * @example
 * ```tsx
 * <LazyMenuIcon name="settings" className="h-4 w-4" />
 * ```
 */
export function LazyMenuIcon({ name, fallbackClassName, className, ...rest }: LazyMenuIconProps) {
  const Icon = name ? getLazyIcon(name) : null;
  const placeholder = <span className={fallbackClassName ?? className} aria-hidden />;
  if (!Icon) return name ? <FALLBACK_ICON className={className} {...rest} /> : placeholder;
  return (
    <Suspense fallback={placeholder}>
      <Icon className={className} {...rest} />
    </Suspense>
  );
}
