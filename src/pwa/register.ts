/**
 * 注册 Service Worker（仅生产构建；开发服务器不启用，避免缓存干扰热更新）。
 * sw.js 由 vite.config.ts 在构建结束时生成，自带版本号与预缓存清单。
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator)) return;

  const swUrl = `${import.meta.env.BASE_URL}sw.js`;
  const start = () => {
    navigator.serviceWorker
      .register(swUrl, { updateViaCache: 'none' })
      .catch((error) => {
        console.warn('[HELIOS] service worker registration failed', error);
      });
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}