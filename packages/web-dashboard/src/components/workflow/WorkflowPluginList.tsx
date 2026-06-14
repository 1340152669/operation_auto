/**
 * WorkflowPluginList —— 已选插件清单（可拖拽排序、可移除）
 *
 * 设计原理：
 * - 接收 plugins + DnD 回调，纯展示组件，不维护内部状态
 * - 顶部空态提示 + 拖入区域，避免空列表无操作引导
 * - 通过 dragOverIndex 在目标位置上方渲染高亮指示线，让用户看清落点
 * - 列表项与移除按钮使用 shadcn-ui 原子（Card / Button），与其它列表统一
 */
import { GripVertical, X } from 'lucide-react';
import type { DragEvent } from 'react';
import { findPluginMeta } from '@/lib/plugins';
import type { WorkflowPluginName } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface WorkflowPluginListProps {
  plugins: WorkflowPluginName[];
  dragOverIndex: number | null;
  onItemDragStart: (index: number) => (e: DragEvent) => void;
  onItemDragOver: (index: number) => (e: DragEvent) => void;
  onItemDrop: (index: number) => (e: DragEvent) => void;
  onListDragOver: (e: DragEvent) => void;
  onListDrop: (e: DragEvent) => void;
  onListDragLeave: () => void;
  onRemove: (name: WorkflowPluginName) => void;
}

export function WorkflowPluginList(props: WorkflowPluginListProps) {
  const {
    plugins,
    dragOverIndex,
    onItemDragStart,
    onItemDragOver,
    onItemDrop,
    onListDragOver,
    onListDrop,
    onListDragLeave,
    onRemove,
  } = props;

  return (
    <div
      onDragOver={onListDragOver}
      onDrop={onListDrop}
      onDragLeave={onListDragLeave}
      className={cn(
        'min-h-[6rem] rounded-lg border border-dashed border-border bg-muted/20 p-3 transition-colors',
        plugins.length === 0 && 'flex items-center justify-center',
      )}
    >
      {plugins.length === 0 && (
        <div className="text-xs text-muted-foreground">从左侧拖拽或点击 + 添加插件</div>
      )}

      {plugins.length > 0 && (
        <ul className="space-y-1.5">
          {plugins.map((name, index) => {
            const meta = findPluginMeta(name);
            if (!meta) return null;
            const Icon = meta.icon;
            return (
              <li key={name} className="space-y-1.5">
                {/* 拖入指示线：仅当悬停目标为本索引时显示 */}
                {dragOverIndex === index && <div className="h-0.5 rounded bg-primary" />}
                <Card
                  draggable
                  onDragStart={onItemDragStart(index)}
                  onDragOver={onItemDragOver(index)}
                  onDrop={onItemDrop(index)}
                  className="flex items-center gap-2 px-2.5 py-2"
                >
                  <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" />
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <div className="flex-1 text-sm font-medium">{meta.title}</div>
                  <span className="text-xs text-muted-foreground">#{index + 1}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => onRemove(name)}
                    aria-label={`移除 ${meta.title}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </Card>
              </li>
            );
          })}
          {/* 末尾追加指示线：悬停在列表空白处时出现 */}
          {dragOverIndex === plugins.length && <li className="h-0.5 rounded bg-primary" />}
        </ul>
      )}
    </div>
  );
}
