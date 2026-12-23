#!/usr/bin/env node
/**
 * 百度普通收录 · API 主动推送
 *
 * 用法（token 不进代码库，读环境变量或本地 .baidu-token 文件）：
 *   BAIDU_PUSH_TOKEN=xxxx node scripts/baidu-push.mjs            # 按今日剩余配额推送还没推过的 URL
 *   BAIDU_PUSH_TOKEN=xxxx node scripts/baidu-push.mjs --dry-run  # 只看会推哪些，不发请求
 *
 * 说明：
 *  - URL 清单来自 dist/sitemap.xml（npm run build 生成）；本地没有 dist 时直接读线上 sitemap
 *  - 已推送的 URL 记在 .baidu-push-state.json（只有 URL 和日期，没有敏感信息，可提交）
 *  - 优先级高的先推（首页 → 行星 → 太阳/图鉴 → 卫星），同优先级保持 sitemap 顺序
 *  - 今日配额用完时百度返回 {"error":400,"message":"over quota"}，脚本正常结束，第二天继续推剩下的
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = 'https://helios.movtrue.com';
const ENDPOINT = 'http://data.zz.baidu.com/urls';
const SITEMAP_LOCAL = resolve(ROOT, 'dist/sitemap.xml');
const SITEMAP_ONLINE = `${SITE}/sitemap.xml`;
const STATE_FILE = resolve(ROOT, '.baidu-push-state.json');
const TOKEN_FILE = resolve(ROOT, '.baidu-token');

const DRY_RUN = process.argv.includes('--dry-run');

function getToken() {
  const env = (process.env.BAIDU_PUSH_TOKEN || '').trim();
  if (env) return env;
  if (existsSync(TOKEN_FILE)) return readFileSync(TOKEN_FILE, 'utf8').trim();
  return '';
}

/** 按优先级排序的 URL 列表 */
async function readSitemapUrls() {
  let xml = '';
  if (existsSync(SITEMAP_LOCAL)) {
    xml = readFileSync(SITEMAP_LOCAL, 'utf8');
  } else {
    const res = await fetch(SITEMAP_ONLINE);
    if (!res.ok) throw new Error(`读取 sitemap 失败：${res.status} ${SITEMAP_ONLINE}`);
    xml = await res.text();
  }
  const items = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = m[1].match(/<loc>([^<]+)<\/loc>/)?.[1]?.trim();
    if (!loc) continue;
    const priority = Number(m[1].match(/<priority>([\d.]+)<\/priority>/)?.[1] ?? 0.5);
    items.push({ loc, priority, i: items.length });
  }
  return items.sort((a, b) => b.priority - a.priority || a.i - b.i).map((it) => it.loc);
}

function loadState() {
  try {
    const raw = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
    if (raw && raw.pushed && typeof raw.pushed === 'object') return { pushed: {}, rejected: {}, ...raw };
  } catch {
    /* 文件不存在或损坏：从头开始 */
  }
  return { pushed: {}, rejected: {} };
}

function saveState(state) {
  state.updatedAt = today;
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n');
}

const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

async function pushBatch(urls, token) {
  // 注意：site 参数不能做 URL 编码（百度不认 https%3A%2F%2F…，会返回 400 site init fail），按平台示例原样拼接
  const url = `${ENDPOINT}?site=${SITE}&token=${encodeURIComponent(token)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: urls.join('\n'),
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: res.status, message: text.slice(0, 200) };
  }
}

async function main() {
  const token = getToken();
  const all = await readSitemapUrls();
  const state = loadState();
  const pending = all.filter((u) => !state.pushed[u] && !state.rejected[u]);
  console.log(`[baidu-push] sitemap ${all.length} 个 URL · 已推送 ${all.filter((u) => state.pushed[u]).length} · 待推送 ${pending.length}`);

  if (!pending.length) {
    console.log('[baidu-push] 全部推完，无需再推。');
    return;
  }
  if (DRY_RUN) {
    pending.forEach((u, i) => console.log(`  ${String(i + 1).padStart(2)}. ${u}`));
    return;
  }
  if (!token) {
    console.error('[baidu-push] 缺少 token：请设置环境变量 BAIDU_PUSH_TOKEN 或写 .baidu-token 文件。');
    process.exitCode = 1;
    return;
  }

  let queue = pending.slice();
  let remain = null; // 未知：先发 1 条探一下今日配额
  let pushedNow = 0;

  while (queue.length) {
    const size = remain === null ? 1 : Math.min(remain, queue.length);
    if (size <= 0) break;
    const batch = queue.slice(0, size);

    let data;
    try {
      data = await pushBatch(batch, token);
    } catch (error) {
      console.error('[baidu-push] 网络错误：', error.message);
      process.exitCode = 1;
      break;
    }

    if (data.error) {
      if (/quota/i.test(String(data.message))) {
        console.log('[baidu-push] 今日配额已用完（over quota），明天继续推剩下的。');
        break;
      }
      console.error('[baidu-push] 百度返回错误：', JSON.stringify(data));
      process.exitCode = 1;
      break;
    }

    const rejected = new Set([...(data.not_same_site || []), ...(data.not_valid || [])]);
    for (const u of batch) {
      if (rejected.has(u)) state.rejected[u] = today;
      else state.pushed[u] = today;
    }
    pushedNow += batch.length - rejected.size;
    remain = typeof data.remain === 'number' ? data.remain : 0;
    console.log(`[baidu-push] 本批 ${batch.length} 条 · 成功 ${batch.length - rejected.size} · 今日剩余配额 ${remain}`);
    queue = queue.filter((u) => !batch.includes(u));
    saveState(state);
    if (remain === 0) {
      console.log('[baidu-push] 今日配额已用完，明天继续推剩下的。');
      break;
    }
  }

  if (pushedNow) saveState(state);
  console.log(`[baidu-push] 本次共推送 ${pushedNow} 条 · 剩余待推 ${queue.length} 条`);
}

main().catch((error) => {
  console.error('[baidu-push] 失败：', error);
  process.exitCode = 1;
});