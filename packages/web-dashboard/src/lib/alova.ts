/**
 * Alova 实例 —— 全局唯一 HTTP 客户端
 *
 * 设计原理：
 * - 使用 fetch 适配器，零额外依赖
 * - statesHook 选用 reactHook 以便在 React 组件内通过 useRequest 等 Hook 消费
 * - baseURL 为 /api，与后端 api-server 契约对齐；开发期由 Vite 代理
 * - 响应统一拆解 { success, data, error } 结构，业务侧只拿 data
 */
import { createAlova, type Method } from 'alova';
import adapterFetch from 'alova/fetch';
import ReactHook from 'alova/react';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export const alovaInstance = createAlova({
  baseURL: '/api',
  statesHook: ReactHook,
  requestAdapter: adapterFetch(),
  cacheFor: null,
  beforeRequest(method) {
    method.config.headers = {
      'Content-Type': 'application/json',
      ...method.config.headers,
    };
  },
  responded: {
    onSuccess: async (response: Response, method: Method) => {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${method.url}`);
      }
      const body = (await response.json()) as ApiResponse<unknown>;
      if (!body.success) {
        throw new Error(body.error ?? '请求失败');
      }
      return body.data;
    },
    onError: (err) => {
      throw err instanceof Error ? err : new Error(String(err));
    },
  },
});
