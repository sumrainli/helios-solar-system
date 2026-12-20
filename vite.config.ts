import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 构建结束后生成 dist/sw.js：
 *  - 预缓存首屏外壳：index.html、manifest、图标、assets（脚本 / 样式 / 字体）、32 张 2K 基础贴图；
 *  - hi_*.webp / hi4_*.webp（8K/4K 与手机端按需 4K）和 models/*.glb 太大，不预缓存，由 SW 在首次请求时放进运行时缓存；
 *  - VERSION 取预缓存文件内容的哈希，每次发布自动更新，旧缓存随之清掉。
 */
function heliosServiceWorker(): Plugin {
  let outDir = '';
  return {
    name: 'helios-service-worker',
    apply: 'build',
    configResolved(config) {
      const resolved = config.build.outDir;
      outDir = resolved.startsWith('/') || /^[A-Za-z]:/.test(resolved) ? resolved : join(config.root, resolved);
    },
    closeBundle() {
      const all = walk(outDir);
      const precache = all.filter(shouldPrecache).sort();
      const templatePath = fileURLToPath(new URL('./src/pwa/sw.template.js', import.meta.url));
      const template = readFileSync(templatePath, 'utf8');

      const hash = createHash('sha256');
      hash.update(template); // SW 逻辑变化也要换版本号（旧缓存随之作废）
      let bytes = 0;
      for (const path of precache) {
        const buf = readFileSync(join(outDir, path));
        bytes += buf.length;
        hash.update(path);
        hash.update(buf);
      }
      const version = `helios-${hash.digest('hex').slice(0, 10)}`;
      const output = template
        .replace('__HELIOS_VERSION__', version)
        .replace('__HELIOS_PRECACHE__', JSON.stringify(precache));

      writeFileSync(join(outDir, 'sw.js'), output);
      console.log(
        `[helios-sw] sw.js → ${precache.length} 个预缓存文件 / ${(bytes / 1048576).toFixed(2)} MB，版本 ${version}`
      );
    },
  };
}

function walk(root: string, dir = root, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) walk(root, full, acc);
    else acc.push(relative(root, full).split(sep).join('/'));
  }
  return acc;
}

function shouldPrecache(path: string): boolean {
  if (path === 'index.html' || path === 'manifest.webmanifest') return true;
  if (path.startsWith('icons/')) return true;
  if (path.startsWith('assets/')) return true;
  if (path.startsWith('textures/moons/')) return true;
  // 2K 基础贴图；高分辨率升级版（hi_*.webp 与手机端按需 4K 的 hi4_*.webp）留给运行时按需缓存
  return /^textures\/[^/]+\.webp$/.test(path) && !/^hi4?_/.test(path.split('/').pop()!);
}

// 相对 base：dist/ 放到任意静态目录（含子路径）都能访问资源
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  plugins: [heliosServiceWorker()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1400,
  },
});