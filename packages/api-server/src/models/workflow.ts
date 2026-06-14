/**
 * 工作流数据模型
 *
 * @remarks
 * - 设计原理：定义工作流的持久化结构和 API 契约
 * - 与 plugin-sdk 无直接依赖，保持模型层的独立性
 */

/** 工作流可选插件标识 */
export type WorkflowPluginName = 'git-plugin' | 'docker-plugin';

/** Docker 单条 -p 端口映射 */
export interface DockerPortMapping {
  /** 宿主机端口，对应 docker run -p 左侧端口 */
  hostPort: string | number;
  /** 容器内部端口，对应 docker run -p 右侧端口 */
  containerPort: string | number;
}

/** 部署配置 */
export interface DeployConfig {
  /** 部署模式：download 表示不需要 Docker，dockerfile/compose 供 docker-plugin 使用 */
  mode: 'download' | 'dockerfile' | 'compose';
  /** Dockerfile 路径（相对仓库根目录），仅 dockerfile 模式使用 */
  dockerfilePath?: string;
  /** Compose 文件名，仅 compose 模式使用 */
  composeFile?: string;
  /** 镜像名称 */
  imageName?: string;
  /** 容器名称 */
  containerName?: string;
  /** 健康检查 URL */
  healthcheckUrl?: string;
  /** Dockerfile 模式的端口映射，会转换为 docker run -p hostPort:containerPort */
  ports?: DockerPortMapping[];
}

/** 工作流定义 */
export interface Workflow {
  /** 工作流唯一标识 */
  id: string;
  /** 工作流名称 */
  name: string;
  /** 远程仓库地址，仅选择 git-plugin 时必填 */
  repositoryUrl?: string;
  /** 分支、tag 或 commit hash */
  branch?: string;
  /** 本地克隆目录 */
  cloneDir: string;
  /** 部署配置 */
  deploy: DeployConfig;
  /** 插件加载与执行顺序 */
  plugins: WorkflowPluginName[];
  /** 创建时间（ISO 字符串） */
  createdAt: string;
  /** 更新时间（ISO 字符串） */
  updatedAt: string;
  /** 创建者（预留字段） */
  createdBy?: string;
  /** 更新者（预留字段） */
  updatedBy?: string;
}

/** 创建工作流的请求体 */
export interface CreateWorkflowRequest {
  /** 工作流展示名称，也用于生成默认镜像和容器名称 */
  name: string;
  /** Git 远程仓库地址，仅选择 git-plugin 时必填 */
  repositoryUrl?: string;
  /** 可选的分支、tag 或 commit hash */
  branch?: string;
  /** 可选的代码下载目录，未传时由后端生成默认目录 */
  cloneDir?: string;
  /** 部署阶段使用的 Docker 配置 */
  deploy: DeployConfig;
  /** 插件加载与执行顺序，未传时按 deploy.mode 兼容旧请求 */
  plugins?: WorkflowPluginName[];
}

/** 更新工作流的请求体（所有字段可选，仅更新传入的字段） */
export interface UpdateWorkflowRequest {
  name?: string;
  repositoryUrl?: string;
  branch?: string;
  cloneDir?: string;
  deploy?: DeployConfig;
  plugins?: WorkflowPluginName[];
}
