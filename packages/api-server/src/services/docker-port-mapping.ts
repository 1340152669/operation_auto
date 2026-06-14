/**
 * Docker 端口映射工具 —— 在 API 配置与插件 env 之间做最小转换
 *
 * @remarks
 * - 设计原理：让 WorkflowService 与 WorkflowRuntime 复用同一份端口规则
 * - 依赖：仅依赖工作流领域类型，不触碰 Repository 或 Docker 命令副作用
 * - 生命周期：纯函数模块，无需初始化或销毁
 *
 * @example
 * const envValue = formatDockerPortMappings([{ hostPort: 8080, containerPort: 80 }]);
 */
import type { DockerPortMapping } from '../models/workflow.js';

const DOCKER_PORT_PATTERN = /^\d{1,5}$/;

/**
 * 格式化 Docker 端口映射
 *
 * @param ports - 工作流部署配置中的端口映射列表，可选。
 * @returns 逗号分隔的 Docker `host:container` 字符串；无端口时返回空字符串。
 *
 * @example
 * formatDockerPortMappings([{ hostPort: '8080', containerPort: '80' }]);
 *
 * @remarks
 * 副作用：无。输出直接作为 docker-plugin 的 DOCKER_PORTS env。
 */
export function formatDockerPortMappings(ports?: DockerPortMapping[]): string {
  if (!ports?.length) {
    // 原因：空端口沿用 docker-plugin 的 -P 自动发布逻辑，保持旧工作流兼容。
    return '';
  }
  return ports.map(port => `${normalizeDockerPort(port.hostPort)}:${normalizeDockerPort(port.containerPort)}`).join(',');
}

/**
 * 校验 Docker 端口映射
 *
 * @param ports - 外部请求传入的端口映射，运行时可能不是类型声明中的数组。
 * @returns true 表示可安全转换为 docker run -p 参数。
 *
 * @example
 * const ok = isDockerPortMappingsValid([{ hostPort: 8080, containerPort: 80 }]);
 *
 * @remarks
 * 副作用：无。仅允许 1-65535 的纯数字端口，避免把任意字符串注入 docker 参数数组。
 */
export function isDockerPortMappingsValid(ports: unknown): ports is DockerPortMapping[] {
  if (ports === undefined) {
    // 原因：端口映射是可选配置，未填写时由 Docker 自动发布 EXPOSE 端口。
    return true;
  }
  if (!Array.isArray(ports)) {
    // 原因：DOCKER_PORTS 会被拆成命令参数，非数组结构无法表达稳定顺序。
    return false;
  }
  return ports.every(port => isDockerPortMappingValid(port));
}

/**
 * 校验单条 Docker 端口映射
 *
 * @param port - 单条端口映射对象。
 * @returns true 表示 hostPort 与 containerPort 都是有效端口。
 *
 * @example
 * const ok = isDockerPortMappingValid({ hostPort: '8080', containerPort: '80' });
 *
 * @remarks
 * 副作用：无。保留 string/number 两种输入，便于前端数字输入框直接提交。
 */
function isDockerPortMappingValid(port: unknown): port is DockerPortMapping {
  if (!port || typeof port !== 'object') {
    // 原因：端口映射必须显式区分宿主机端口和容器端口，避免字符串二次解析。
    return false;
  }

  const mapping = port as Partial<DockerPortMapping>;
  return isDockerPortValid(mapping.hostPort) && isDockerPortValid(mapping.containerPort);
}

/**
 * 校验 Docker 端口值
 *
 * @param value - 端口值，可来自文本框字符串或数字输入框。
 * @returns true 表示端口在 Docker 可接受的 TCP/UDP 端口范围内。
 *
 * @example
 * const ok = isDockerPortValid(8080);
 *
 * @remarks
 * 副作用：无。不支持 IP 前缀和协议后缀，当前只实现用户要求的两个端口输入。
 */
function isDockerPortValid(value: unknown): value is string | number {
  const normalized = normalizeDockerPort(value);
  if (!DOCKER_PORT_PATTERN.test(normalized)) {
    // 原因：只允许纯数字端口，避免把协议、IP 或其他 Docker 参数混入当前字段。
    return false;
  }

  const port = Number(normalized);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

/**
 * 规范化 Docker 端口值
 *
 * @param value - 端口值，可来自文本框字符串或数字输入框。
 * @returns 去除首尾空白后的端口字符串。
 *
 * @example
 * const port = normalizeDockerPort(' 8080 ');
 *
 * @remarks
 * 副作用：无。格式校验仍由 isDockerPortValid 负责。
 */
function normalizeDockerPort(value: unknown): string {
  return String(value).trim();
}
