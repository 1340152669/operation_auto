/**
 * 插件元数据 —— 工作流可选插件清单与字段定义
 *
 * 设计原理：
 * - 单一真相来源：左侧调色板、已选列表、动态字段、校验全部从此读取
 * - 与后端 WorkflowPluginName 联合类型保持同步；字段语义对齐 docs/architecture/domain-model.md
 * - 仅声明描述性数据，不放任何 React 视图，方便在 hook / 校验中复用
 */
import { GitBranch, Container } from 'lucide-react';
import type { ComponentType } from 'react';
import type { WorkflowPluginName } from '@/api/client';

/** 单个表单字段所需要的元信息 */
export interface PluginField {
  /** 字段唯一 key，对应 FormState 中的属性名 */
  key:
    | 'repositoryUrl'
    | 'branch'
    | 'cloneDir'
    | 'deployMode'
    | 'imageName'
    | 'containerName'
    | 'hostPort'
    | 'containerPort';
  /** 展示标签 */
  label: string;
  /** 控件类型：text 输入或 select */
  type: 'text' | 'select';
  /** 占位符 */
  placeholder?: string;
  /** 字段说明 */
  hint?: string;
  /** 选择控件的可选项，仅 type='select' 使用 */
  options?: Array<{ value: string; label: string }>;
  /** 是否必填；不能由插件本身决定（如 deployMode 取决于其他插件），故默认 false */
  required?: boolean;
}

/** 插件元描述：用于左侧调色板和已选列表渲染 */
export interface PluginMeta {
  /** 插件标识，与后端字段 plugins[i] 一致 */
  name: WorkflowPluginName;
  /** 中文展示名 */
  title: string;
  /** 简介文案 */
  description: string;
  /** 列表图标 */
  icon: ComponentType<{ className?: string }>;
  /** 该插件在表单中需要展示的字段集合 */
  fields: PluginField[];
}

/** 插件清单：顺序即为左侧调色板默认呈现顺序 */
export const PLUGIN_REGISTRY: PluginMeta[] = [
  {
    name: 'git-plugin',
    title: 'Git 拉取',
    description: '从远程仓库 clone / pull 到本地目录',
    icon: GitBranch,
    fields: [
      {
        key: 'repositoryUrl',
        label: '仓库地址',
        type: 'text',
        placeholder: 'https://github.com/org/repo.git',
        hint: '支持 HTTP(S) 或 SSH',
        required: true,
      },
      {
        key: 'branch',
        label: '分支 / Tag',
        type: 'text',
        placeholder: 'main',
      },
    ],
  },
  {
    name: 'docker-plugin',
    title: 'Docker 部署',
    description: '基于 Dockerfile 或 Compose 在目标机器构建并运行容器',
    icon: Container,
    fields: [
      {
        key: 'deployMode',
        label: '部署模式',
        type: 'select',
        options: [
          { value: 'dockerfile', label: 'dockerfile' },
          { value: 'compose', label: 'compose' },
        ],
        hint: '未启用 Docker 插件时自动切换为 download',
        required: true,
      },
      {
        key: 'imageName',
        label: '镜像名',
        type: 'text',
        placeholder: '留空由后端按工作流名生成',
      },
      {
        key: 'containerName',
        label: '容器名',
        type: 'text',
        placeholder: '留空由后端按工作流名生成',
      },
      {
        key: 'hostPort',
        label: '宿主机端口',
        type: 'text',
        placeholder: '例如：8080',
        hint: 'Dockerfile 模式下生成 docker run -p 左侧端口',
        required: true,
      },
      {
        key: 'containerPort',
        label: '容器端口',
        type: 'text',
        placeholder: '例如：80',
        hint: 'Dockerfile 模式下生成 docker run -p 右侧端口',
        required: true,
      },
    ],
  },
];

/** 从插件名查元数据，找不到时返回 undefined（调用方应过滤） */
export function findPluginMeta(name: WorkflowPluginName): PluginMeta | undefined {
  return PLUGIN_REGISTRY.find((p) => p.name === name);
}
