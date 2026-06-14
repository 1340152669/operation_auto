/**
 * 工作流表单状态与校验 —— 提交 / 运行时复用同一规则
 *
 * 设计原理：
 * - FormState 单一来源；字段集合包含所有插件可能用到的字段，未启用的插件其字段不参与校验
 * - validateField 输出错误文案或 null；提交与 onChange 都调用同一函数（form-runtime-validation 技能）
 * - 字段必填性依赖"是否启用对应插件"动态决定，避免对前端字段做硬编码 required
 */
import type { WorkflowPluginName, CreateWorkflowPayload } from '@/api/client';

/** 部署模式枚举，与后端 DeployConfig.mode 一致 */
export type DeployMode = 'download' | 'dockerfile' | 'compose';

/** 表单字段标识；与 PluginField.key 集合一致 + 通用字段 name */
export type FieldKey =
  | 'name'
  | 'repositoryUrl'
  | 'branch'
  | 'cloneDir'
  | 'deployMode'
  | 'imageName'
  | 'containerName'
  | 'hostPort'
  | 'containerPort';

/** 表单错误集合 */
export type FormErrors = Partial<Record<FieldKey, string>>;

/** 表单状态：所有字段都常驻，未启用插件时简单忽略 */
export interface FormState {
  name: string;
  repositoryUrl: string;
  branch: string;
  cloneDir: string;
  deployMode: DeployMode;
  imageName: string;
  containerName: string;
  /** Dockerfile 模式下映射到宿主机的端口，对应 docker run -p 左侧 */
  hostPort: string;
  /** Dockerfile 模式下容器内部监听端口，对应 docker run -p 右侧 */
  containerPort: string;
  /** 已选择的插件列表，顺序代表执行顺序 */
  plugins: WorkflowPluginName[];
}

/** 初始表单值：默认无插件，模式为 download；用户拖入 docker-plugin 时再切换 */
export const INITIAL_FORM: FormState = {
  name: '',
  repositoryUrl: '',
  branch: '',
  cloneDir: '',
  deployMode: 'download',
  imageName: '',
  containerName: '',
  hostPort: '',
  containerPort: '',
  plugins: [],
};

/**
 * 单字段校验：返回错误文案或 null
 *
 * @param field - 待校验字段
 * @param value - 当前字段值（FormState 中对应字段）
 * @param form - 完整表单状态，用于跨字段联动（如 plugins 影响 repositoryUrl 必填性）
 * @returns 错误文案；通过返回 null
 *
 * @example
 * validateField('repositoryUrl', form.repositoryUrl, form)
 *
 * @remarks
 * 与后端 WorkflowService.validateCreateRequest 字段语义对齐：
 * - name 非空
 * - 含 git-plugin 时 repositoryUrl 必填且为 http(s)/ssh
 * - cloneDir 不允许 ".." 路径穿越
 * - 含 docker-plugin 但不含 git-plugin 时 cloneDir 必填
 * - deployMode：含 docker-plugin 时只能为 dockerfile/compose；不含时只能为 download
 */
export function validateField(field: FieldKey, value: string, form: FormState): string | null {
  const hasGit = form.plugins.includes('git-plugin');
  const hasDocker = form.plugins.includes('docker-plugin');
  const needsDockerPorts = hasDocker && form.deployMode === 'dockerfile';
  switch (field) {
    case 'name':
      return value.trim() ? null : '工作流名称不能为空';
    case 'repositoryUrl': {
      if (!hasGit) return null;
      const v = value.trim();
      if (!v) return '选择 git-plugin 时仓库地址不能为空';
      if (!/^https?:\/\/.+/.test(v) && !/^git@.+/.test(v)) {
        return '仓库地址必须是 HTTP(S) 或 SSH 形式';
      }
      return null;
    }
    case 'cloneDir': {
      const v = value.trim();
      if (v.split(/[\\/]/).includes('..')) return '目录不能包含 ".." 路径穿越';
      if (hasDocker && !hasGit && !v) return '仅启用 docker-plugin 时必须填写已有文件目录';
      return null;
    }
    case 'deployMode':
      if (hasDocker && !['dockerfile', 'compose'].includes(value)) {
        return '启用 docker-plugin 时部署模式必须是 dockerfile 或 compose';
      }
      if (!hasDocker && value !== 'download') {
        return '未启用 docker-plugin 时部署模式必须是 download';
      }
      return null;
    case 'hostPort':
      if (!needsDockerPorts) return null;
      return validateDockerPort(value, '宿主机端口');
    case 'containerPort':
      if (!needsDockerPorts) return null;
      return validateDockerPort(value, '容器端口');
    default:
      return null;
  }
}

/** 计算所有字段的错误；提交时调用 */
export function validateAll(form: FormState): FormErrors {
  const fields: FieldKey[] = ['name', 'repositoryUrl', 'branch', 'cloneDir', 'deployMode', 'imageName', 'containerName', 'hostPort', 'containerPort'];
  const next: FormErrors = {};
  fields.forEach((f) => {
    const msg = validateField(f, String(form[f]), form);
    if (msg) next[f] = msg;
  });
  return next;
}

/** 是否存在任意字段错误 */
export function hasError(errors: FormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

/**
 * 切换插件后联动调整 deployMode
 *
 * @remarks
 * - 启用 docker-plugin：若当前为 download，自动切换到 dockerfile，避免必触发的校验失败
 * - 取消 docker-plugin：deployMode 强制回到 download，防止留下脏值
 */
export function reconcileFormByPlugins(form: FormState): FormState {
  const hasDocker = form.plugins.includes('docker-plugin');
  if (hasDocker && form.deployMode === 'download') {
    return { ...form, deployMode: 'dockerfile' };
  }
  if (!hasDocker && form.deployMode !== 'download') {
    return { ...form, deployMode: 'download' };
  }
  return form;
}

/** 将表单状态序列化为后端创建请求体；trim 空字符串转 undefined */
export function toCreatePayload(form: FormState): CreateWorkflowPayload {
  const trim = (s: string): string | undefined => (s.trim() ? s.trim() : undefined);
  const ports =
    form.deployMode === 'dockerfile' && form.hostPort.trim() && form.containerPort.trim()
      ? [{ hostPort: form.hostPort.trim(), containerPort: form.containerPort.trim() }]
      : undefined;
  return {
    name: form.name.trim(),
    repositoryUrl: trim(form.repositoryUrl),
    branch: trim(form.branch),
    cloneDir: trim(form.cloneDir),
    deploy: {
      mode: form.deployMode,
      imageName: trim(form.imageName),
      containerName: trim(form.containerName),
      ports,
    },
    plugins: form.plugins,
  };
}

/**
 * 校验 Docker 端口输入
 *
 * @param value - 用户输入的端口字符串。
 * @param label - 用于错误文案的字段名称。
 * @returns 错误文案；通过返回 null。
 *
 * @example
 * validateDockerPort('8080', '宿主机端口')
 *
 * @remarks
 * 副作用：无。规则与后端 deploy.ports 校验保持一致，仅允许 1-65535 的纯数字端口。
 */
function validateDockerPort(value: string, label: string): string | null {
  const v = value.trim();
  if (!v) return `${label}不能为空`;
  if (!/^\d{1,5}$/.test(v)) return `${label}必须是数字端口`;
  const port = Number(v);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? null : `${label}必须在 1-65535 之间`;
}
