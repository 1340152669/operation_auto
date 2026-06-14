/**
 * 插件拖拽编排 Hook —— 原生 HTML5 DnD
 *
 * 设计原理：
 * - 单一来源：plugins 数组（顺序即执行顺序）
 * - 三种拖拽场景统一通过 dataTransfer 的字符串协议传递：
 *   1) palette → list：MIME `application/x-plugin-add` + 插件名
 *   2) list   → list：MIME `application/x-plugin-move` + 起始索引
 *   3) list   → palette（外部）：直接调用 remove(name)，无需拖拽
 * - dragOverIndex 仅 UI 高亮使用，不参与状态决策；放下时计算最终插入位置
 */
import { useState, type DragEvent } from 'react';
import type { WorkflowPluginName } from '@/api/client';

/** dataTransfer MIME 协议：识别拖拽来源 */
const MIME_ADD = 'application/x-plugin-add';
const MIME_MOVE = 'application/x-plugin-move';

export interface UsePluginDndOptions {
  /** 当前已选插件 */
  plugins: WorkflowPluginName[];
  /** 修改插件列表的回调；外层据此触发 reconcileFormByPlugins */
  onChange: (next: WorkflowPluginName[]) => void;
}

export interface UsePluginDndApi {
  /** 当前拖拽悬停的目标索引；null 表示无悬停 */
  dragOverIndex: number | null;
  /** 调色板项的拖拽起始事件 */
  onPaletteDragStart: (name: WorkflowPluginName) => (e: DragEvent) => void;
  /** 已选列表项的拖拽起始事件 */
  onItemDragStart: (index: number) => (e: DragEvent) => void;
  /** 已选列表项的拖拽悬停事件 */
  onItemDragOver: (index: number) => (e: DragEvent) => void;
  /** 已选列表项放下事件 */
  onItemDrop: (index: number) => (e: DragEvent) => void;
  /** 已选列表区域（空白处）的悬停 / 放下；用于尾部追加 */
  onListDragOver: (e: DragEvent) => void;
  onListDrop: (e: DragEvent) => void;
  /** 离开拖拽区域时清空高亮 */
  onListDragLeave: () => void;
  /** 通过 + 按钮添加插件 */
  add: (name: WorkflowPluginName) => void;
  /** 移除指定插件 */
  remove: (name: WorkflowPluginName) => void;
}

/**
 * 提供插件列表的拖拽编排能力
 *
 * @example
 * const dnd = usePluginDnd({ plugins, onChange: setPlugins });
 */
export function usePluginDnd({ plugins, onChange }: UsePluginDndOptions): UsePluginDndApi {
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  /** 添加插件：已存在则忽略，确保唯一性 */
  function add(name: WorkflowPluginName) {
    if (plugins.includes(name)) return;
    onChange([...plugins, name]);
  }

  /** 移除插件 */
  function remove(name: WorkflowPluginName) {
    onChange(plugins.filter((p) => p !== name));
  }

  /** 统一从 dataTransfer 读取数据；不同 MIME 表示不同操作 */
  function readDrop(e: DragEvent): { kind: 'add'; name: WorkflowPluginName } | { kind: 'move'; from: number } | null {
    const addName = e.dataTransfer.getData(MIME_ADD) as WorkflowPluginName;
    if (addName) return { kind: 'add', name: addName };
    const moveFrom = e.dataTransfer.getData(MIME_MOVE);
    if (moveFrom) return { kind: 'move', from: Number(moveFrom) };
    return null;
  }

  /** 计算插入后的新数组：处理跨索引位移与去重 */
  function applyDrop(payload: { kind: 'add'; name: WorkflowPluginName } | { kind: 'move'; from: number }, to: number) {
    if (payload.kind === 'add') {
      if (plugins.includes(payload.name)) return;
      const next = [...plugins];
      next.splice(to, 0, payload.name);
      onChange(next);
      return;
    }
    const { from } = payload;
    if (from === to || from === to - 1) return;
    const next = [...plugins];
    const [moved] = next.splice(from, 1);
    next.splice(from < to ? to - 1 : to, 0, moved);
    onChange(next);
  }

  return {
    dragOverIndex,
    onPaletteDragStart: (name) => (e) => {
      e.dataTransfer.setData(MIME_ADD, name);
      e.dataTransfer.effectAllowed = 'copy';
    },
    onItemDragStart: (index) => (e) => {
      e.dataTransfer.setData(MIME_MOVE, String(index));
      e.dataTransfer.effectAllowed = 'move';
    },
    onItemDragOver: (index) => (e) => {
      e.preventDefault();
      setDragOverIndex(index);
    },
    onItemDrop: (index) => (e) => {
      e.preventDefault();
      const payload = readDrop(e);
      setDragOverIndex(null);
      if (!payload) return;
      applyDrop(payload, index);
    },
    onListDragOver: (e) => {
      e.preventDefault();
      setDragOverIndex(plugins.length);
    },
    onListDrop: (e) => {
      e.preventDefault();
      const payload = readDrop(e);
      setDragOverIndex(null);
      if (!payload) return;
      applyDrop(payload, plugins.length);
    },
    onListDragLeave: () => setDragOverIndex(null),
    add,
    remove,
  };
}
