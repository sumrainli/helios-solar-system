import { defineConfig } from 'vite';

// 相对 base：dist/ 放到任意静态目录（含子路径）都能访问资源
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1400,
  },
});