/**
 * Vite 配置 —— React + 路径别名 + API 代理
 *
 * 设计原理：
 * - 使用 @vitejs/plugin-react 支持 React 19 + JSX 自动运行时
 * - 别名 @ -> src，与 shadcn-ui 的导入约定保持一致
 * - 代理 /api 到后端 api-server，避免开发期跨域
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    // 原因：部分本地沙箱不允许监听 IPv6 loopback，显式使用 IPv4 保持 dev 启动稳定
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
