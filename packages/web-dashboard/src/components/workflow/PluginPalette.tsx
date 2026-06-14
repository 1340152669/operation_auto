/**
 * PluginPalette —— 工作流创建页左侧插件库
 *
 * 设计原理：
 * - 仅做展示与触发（点击 + / 拖出），不持有任何选中状态
 * - 通过 disabled 视觉表达"已加入工作流"，避免用户重复添加
 * - 拖拽事件透传到外部 hook，组件本身保持纯 UI
 * - 卡片与按钮使用 shadcn-ui 原子（Card / Button），统一阴影与交互态
 */
import { Plus } from 'lucide-react';
import type { DragEvent } from 'react';
import { PLUGIN_REGISTRY } from '@/lib/plugins';
import type { WorkflowPluginName } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface PluginPaletteProps {
  /** 已选插件，用于禁用对应卡片 */
  selected: WorkflowPluginName[];
  /** 点击 + 时触发；调用方负责判重 */
  onAdd: (name: WorkflowPluginName) => void;
  /** 拖拽起始；返回符合 React DragEventHandler 的回调 */
  onDragStart: (name: WorkflowPluginName) => (e: DragEvent) => void;
}

export function PluginPalette({ selected, onAdd, onDragStart }: PluginPaletteProps) {
  return (
    <aside className="w-64 shrink-0 space-y-2">
      {/* 区域：标题；设计：与右侧字段卡片标题保持视觉分量 */}
      <div className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">插件库</div>

      <ul className="space-y-2">
        {PLUGIN_REGISTRY.map(({ name, title, description, icon: Icon }) => {
          const isSelected = selected.includes(name);
          return (
            <li key={name}>
              <Card
                draggable={!isSelected}
                onDragStart={onDragStart(name)}
                className={cn(
                  'flex items-start gap-3 p-3 transition-colors',
                  isSelected ? 'opacity-50' : 'cursor-grab hover:border-primary/50 hover:bg-muted/30',
                )}
              >
                <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium leading-tight">{title}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{description}</div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-6 w-6 shrink-0"
                  disabled={isSelected}
                  onClick={() => onAdd(name)}
                  aria-label={`添加 ${title}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </Card>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
