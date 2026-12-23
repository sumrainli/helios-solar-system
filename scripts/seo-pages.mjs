/**
 * 构建结束后生成 SEO 用的静态页面（纯 HTML，不依赖 JS，供百度等搜索引擎抓取）：
 *   dist/bodies/index.html        —— 天体图鉴目录
 *   dist/sun/index.html           —— 太阳
 *   dist/planets/<id>/index.html  —— 水星 … 海王星、冥王星
 *   dist/moons/<id>/index.html    —— 21 颗主要卫星
 *   dist/sitemap.xml              —— 上述页面 + 首页
 *
 * 数据直接取自 src/data/bodies.ts：用 Vite 库模式把数据模块编成临时 ESM 再 import，
 * 这样静态页与 3D 应用共用同一份数据，不会漂移。
 */
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const CACHE = join(ROOT, 'node_modules', '.cache', 'helios-seo');
const SITE = 'https://helios.movtrue.com';
const SITE_NAME = '太阳系观测仪 · HELIOS';
const TODAY = new Date().toISOString().slice(0, 10);

/* ---------- 载入数据 ---------- */
await build({
  configFile: false,
  logLevel: 'error',
  root: ROOT,
  build: {
    lib: { entry: 'src/data/bodies.ts', formats: ['es'], fileName: 'bodies' },
    outDir: CACHE,
    emptyOutDir: true,
    minify: false,
    target: 'es2022',
  },
});
const { SUN, PLANETS, ORBITAL_ELEMENTS } = await import(pathToFileURL(join(CACHE, 'bodies.js')).href + `?t=${Date.now()}`);
rmSync(CACHE, { recursive: true, force: true });

/* ---------- 小工具 ---------- */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const trimDesc = (s, n = 118) => (s.length <= n ? s : s.slice(0, n).replace(/[，。；、\s]+$/, '') + '…');

const EARTH_R = 6371;
const periodText = (d) => {
  if (d >= 365.25) {
    const y = d / 365.25;
    return `${y >= 10 ? y.toFixed(1) : y.toFixed(2)} 年（${d.toFixed(2)} 天）`;
  }
  if (d >= 1) return `${d.toFixed(2)} 天`;
  return `${(d * 24).toFixed(1)} 小时`;
};
const rotationText = (d) => {
  const a = Math.abs(d);
  const unit = a < 1 ? `${(a * 24).toFixed(1)} 小时` : `${a.toFixed(a < 10 ? 2 : 1)} 天`;
  return d < 0 ? `${unit}（逆行）` : unit;
};

const BASE_CSS = `
:root{--bg:#04060b;--ink:#f1ece2;--soft:#c9c6bd;--dim:#8e93a3;--gold:#efc27c;--line:rgba(235,228,214,.13)}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:radial-gradient(ellipse at 50% -10%,#141a2c 0%,#04060b 55%);color:var(--ink);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif;
  line-height:1.8;font-size:15px}
a{color:var(--gold);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:820px;margin:0 auto;padding:0 22px 60px}
.top{display:flex;justify-content:space-between;align-items:center;padding:18px 0;
  border-bottom:1px solid var(--line);font-size:12px;letter-spacing:.12em}
.brand{color:var(--ink);font-weight:600;letter-spacing:.14em}
.top nav a{margin-left:16px;color:var(--dim)}
.crumb{font-size:12px;color:var(--dim);margin:26px 0 0;letter-spacing:.04em}
.crumb a{color:var(--dim)}
h1{font-family:"Songti SC","STSong","Noto Serif SC",serif;font-size:clamp(2rem,6vw,3rem);margin:10px 0 0;
  font-weight:600;letter-spacing:.02em;line-height:1.2}
h1 .en{font-family:"Cormorant Garamond",Georgia,serif;font-size:.42em;letter-spacing:.32em;color:var(--gold);
  display:block;margin-top:8px;font-weight:500}
.tag{font-family:"Songti SC","STSong","Noto Serif SC",serif;font-size:1.15rem;color:var(--gold);margin:14px 0 0}
.desc{margin:12px 0 0;color:var(--soft)}
blockquote{margin:18px 0 0;padding:12px 16px;border-left:2px solid var(--gold);background:rgba(239,194,124,.06);
  border-radius:0 10px 10px 0;color:var(--soft);font-size:.94rem}
h2{font-family:"Songti SC","STSong","Noto Serif SC",serif;font-size:1.15rem;margin:34px 0 10px;
  padding-bottom:8px;border-bottom:1px solid var(--line);font-weight:600}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:0 24px;margin:22px 0 0;padding:0}
.stats div{padding:10px 0;border-bottom:1px solid rgba(235,228,214,.07)}
.stats dt{font-size:11.5px;letter-spacing:.1em;color:var(--dim)}
.stats dd{margin:2px 0 0;font-size:.95rem}
.stats small{display:block;color:var(--dim);font-size:11.5px;font-weight:400}
.links{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
.links a{display:inline-block;padding:6px 14px;border:1px solid rgba(239,194,124,.28);border-radius:999px;
  font-size:13px;color:var(--ink);background:rgba(239,194,124,.05)}
.links a:hover{border-color:var(--gold);text-decoration:none}
.cta{display:inline-block;margin:30px 0 0;padding:12px 24px;border-radius:999px;
  background:rgba(239,194,124,.14);border:1px solid rgba(239,194,124,.4);color:var(--gold);font-size:15px}
.cta:hover{background:rgba(239,194,124,.22);text-decoration:none}
.pager{display:flex;justify-content:space-between;gap:16px;margin-top:30px;font-size:13px;color:var(--dim)}
.toc{columns:2;column-gap:30px}
.toc a{display:block;padding:7px 0;border-bottom:1px dashed rgba(235,228,214,.08);color:var(--ink)}
.toc a small{color:var(--dim);margin-left:8px;font-size:11px}
.toc .sub{font-size:11px;letter-spacing:.14em;color:var(--dim);margin:14px 0 2px;display:block}
@media (max-width:560px){.toc{columns:1}}
footer{margin-top:44px;padding-top:16px;border-top:1px solid var(--line);font-size:11.5px;color:var(--dim);line-height:1.9}
`;

/* ---------- 页面外壳 ---------- */
function page({ title, description, canonicalPath, body, jsonLd, depth }) {
  const up = '../'.repeat(depth);
  const canonical = `${SITE}${canonicalPath}`;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index,follow">
<link rel="canonical" href="${canonical}">
<meta name="theme-color" content="#04060b">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(SITE_NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}/icons/icon-512.png">
<link rel="icon" type="image/png" sizes="192x192" href="${up}icons/icon-192.png">
<link rel="apple-touch-icon" href="${up}icons/apple-touch-icon.png">
<link rel="manifest" href="${up}manifest.webmanifest">
<style>${BASE_CSS}</style>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
</head>
<body>
<div class="wrap">
  <header class="top">
    <a class="brand" href="${up}">HELIOS · 太阳系观测仪</a>
    <nav><a href="${up}bodies/">天体图鉴</a><a href="${up}">3D 观测仪</a></nav>
  </header>
${body}
  <footer>
    ${esc(SITE_NAME)} · 数据来自 NASA Planetary Fact Sheet、NASA Moon Pages 与 JPL 近似轨道要素。<br>
    文字档案页 · <a href="${up}">打开 3D 太阳系观测仪</a> · <a href="${up}bodies/">全部天体</a>
  </footer>
</div>
</body>
</html>
`;
}

/* ---------- 单个天体页 ---------- */
function statRows(rows) {
  return `<dl class="stats">${rows
    .map(([k, v, note]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}${note ? `<small>${esc(note)}</small>` : ''}</dd></div>`)
    .join('')}</dl>`;
}

const outLinks = []; // sitemap 条目 { loc, priority }

/* 太阳 */
{
  const s = SUN;
  const desc = trimDesc(`${s.desc} ${s.tagline}`);
  const body = `
  <p class="crumb"><a href="../">首页</a> / <a href="../bodies/">天体图鉴</a> / 太阳</p>
  <h1>太阳<span class="en">SOL</span></h1>
  <p class="tag">${esc(s.tagline)}</p>
  <p class="desc">${esc(s.desc)}</p>
  <blockquote>太阳核心每秒把约 6 亿吨氢聚变成氦；整个太阳系 99.86% 的质量都在它身上。</blockquote>
  ${statRows([
    ['直径', '1,392,700 km', '地球的 109 倍'],
    ['表面温度', '5,505 °C', '有效温度约 5,772 K'],
    ['自转周期', '25.4 天', '赤道自转周期'],
    ['年龄', '约 46 亿年', '主序星阶段'],
    ['质量占比', '99.86%', '占太阳系总质量'],
    ['光谱类型', 'G2V', '黄矮星'],
  ])}
  <a class="cta" href="../?focus=sun">在 3D 太阳系观测仪中查看太阳 →</a>`;
  mkdirSync(join(DIST, 'sun'), { recursive: true });
  writeFileSync(
    join(DIST, 'sun', 'index.html'),
    page({
      title: '太阳｜太阳系观测仪 – 直径 139 万公里、表面温度 5,505 °C',
      description: desc,
      canonicalPath: '/sun/',
      body,
      depth: 1,
      jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: '太阳', url: `${SITE}/sun/`, description: desc, isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: `${SITE}/` } },
    })
  );
  outLinks.push({ loc: `${SITE}/sun/`, priority: '0.7' });
}

/* 行星（含冥王星） */
PLANETS.forEach((p, idx) => {
  const orbit = ORBITAL_ELEMENTS[p.id];
  const kind = p.dwarf ? '矮行星' : '行星';
  const diam = fmt(p.radiusKm * 2);
  const rows = [
    ['轨道半长轴', `${p.au} AU`, `约 ${(p.au * 149.6).toFixed(1)} 百万公里`],
    ['赤道直径', `${diam} km`, `地球的 ${(p.radiusKm / EARTH_R).toFixed(2)} 倍`],
    ['公转周期', periodText(p.periodDays), `绕太阳一周`],
    ['自转周期', rotationText(p.rotationDays), '相对恒星自转一周'],
    ['平均温度', `${p.tempC} °C`, '表面平均温度'],
    ['已知卫星', `${p.moonCount} 颗`, p.moons.length ? `下方列出 ${p.moons.length} 颗主要卫星` : '没有天然卫星'],
    ['转轴倾角', `${p.tiltDeg}°`, p.id === 'uranus' ? '几乎“躺着”自转' : p.id === 'venus' ? '几乎倒立着自转' : '相对公转轨道面'],
    ['轨道速度', `${p.orbitalSpeed} km/s`, '相对太阳的平均速度'],
  ];
  if (orbit) {
    const ecc = Number(orbit.ecc).toFixed(4);
    const inc = Math.abs(orbit.incDeg) < 0.01 ? 0 : orbit.incDeg;
    rows.push(['轨道偏心率', ecc]);
    rows.push(['轨道倾角', `${inc.toFixed(2)}°`, '相对黄道面']);
  }
  const moonsHtml = p.moons.length
    ? `<h2>主要卫星（${p.moons.length} / ${p.moonCount}）</h2>
  <div class="links">${p.moons
    .map((m) => `<a href="../../moons/${m.id}/">${esc(m.name)} <small>直径 ${fmt(m.radiusKm * 2)} km</small></a>`)
    .join('')}</div>`
    : '';
  const prev = idx > 0 ? PLANETS[idx - 1] : null;
  const next = idx < PLANETS.length - 1 ? PLANETS[idx + 1] : null;
  const pager = `<div class="pager"><span>${prev ? `← <a href="../${prev.id}/">${esc(prev.name)}</a>` : ''}</span><span>${
    next ? `<a href="../${next.id}/">${esc(next.name)}</a> →` : ''
  }</span></div>`;
  const desc = trimDesc(`${p.name}（${p.en}）· ${p.desc}`);
  const title = `${p.name}｜太阳系观测仪 – 直径 ${diam} km、公转 ${periodText(p.periodDays)}、${p.moonCount} 颗卫星`;
  const body = `
  <p class="crumb"><a href="../../">首页</a> / <a href="../../bodies/">天体图鉴</a> / ${kind} / ${esc(p.name)}</p>
  <h1>${esc(p.name)}<span class="en">${esc(p.en)}</span></h1>
  <p class="tag">${esc(p.tagline)}</p>
  <p class="desc">${esc(p.desc)}</p>
  ${p.highlight ? `<blockquote>${esc(p.highlight)}</blockquote>` : ''}
  ${statRows(rows)}
  ${moonsHtml}
  <a class="cta" href="../../?focus=${p.id}">在 3D 太阳系观测仪中查看${esc(p.name)} →</a>
  ${pager}`;
  mkdirSync(join(DIST, 'planets', p.id), { recursive: true });
  writeFileSync(
    join(DIST, 'planets', p.id, 'index.html'),
    page({
      title,
      description: desc,
      canonicalPath: `/planets/${p.id}/`,
      body,
      depth: 2,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: p.name,
        url: `${SITE}/planets/${p.id}/`,
        description: desc,
        about: { '@type': p.dwarf ? 'Thing' : 'Planet', name: p.name },
        isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: `${SITE}/` },
      },
    })
  );
  outLinks.push({ loc: `${SITE}/planets/${p.id}/`, priority: p.dwarf ? '0.6' : '0.8' });
});

/* 卫星 */
PLANETS.forEach((p) => {
  p.moons.forEach((m) => {
    const period = Math.abs(m.periodDays);
    const rows = [
      ['母星', p.name],
      ['平均直径', `${fmt(m.radiusKm * 2)} km`, m.id === 'moon' ? '地球唯一的天然卫星' : `约地球月球的 ${(m.radiusKm / 1737.4).toFixed(2)} 倍`],
      ['公转周期', periodText(period), `绕${p.name}一周`],
      ['距母星距离', `${fmt(m.distKm)} km`, '轨道平均距离'],
      ['轨道方向', m.periodDays < 0 ? '逆行' : '顺行', '潮汐锁定 · 同步自转'],
    ];
    const siblings = p.moons.filter((x) => x.id !== m.id);
    const sib = siblings.length
      ? `<h2>${esc(p.name)}的其他卫星</h2><div class="links">${siblings
          .map((x) => `<a href="../${x.id}/">${esc(x.name)}</a>`)
          .join('')}</div>`
      : '';
    const desc = trimDesc(`${m.name}（${m.en}）是${p.name}的卫星。${m.desc}`);
    const title = `${m.name}｜太阳系观测仪 – ${p.name}的卫星，直径 ${fmt(m.radiusKm * 2)} km`;
    const body = `
  <p class="crumb"><a href="../../">首页</a> / <a href="../../bodies/">天体图鉴</a> / <a href="../../planets/${p.id}/">${esc(p.name)}</a> / 卫星</p>
  <h1>${esc(m.name)}<span class="en">${esc(m.en)}</span></h1>
  <p class="tag">环绕${esc(p.name)}运行</p>
  <p class="desc">${esc(m.desc)}</p>
  <blockquote>它被${esc(p.name)}的引力潮汐锁定，始终以同一面朝向母星。</blockquote>
  ${statRows(rows)}
  <a class="cta" href="../../?focus=${m.id}">在 3D 太阳系观测仪中查看${esc(m.name)} →</a>
  <div class="pager"><span>← <a href="../../planets/${p.id}/">${esc(p.name)}</a></span><span></span></div>
  ${sib}`;
    mkdirSync(join(DIST, 'moons', m.id), { recursive: true });
    writeFileSync(
      join(DIST, 'moons', m.id, 'index.html'),
      page({
        title,
        description: desc,
        canonicalPath: `/moons/${m.id}/`,
        body,
        depth: 2,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: m.name,
          url: `${SITE}/moons/${m.id}/`,
          description: desc,
          isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: `${SITE}/` },
        },
      })
    );
    outLinks.push({ loc: `${SITE}/moons/${m.id}/`, priority: '0.6' });
  });
});

/* 图鉴目录 */
{
  const planetsSec = PLANETS.filter((p) => !p.dwarf)
    .map((p) => `<a href="../planets/${p.id}/">${esc(p.name)}<small>${esc(p.en)}</small></a>`)
    .join('');
  const dwarfs = PLANETS.filter((p) => p.dwarf);
  const moonsSec = PLANETS.map(
    (p) => `<a href="../planets/${p.id}/">${esc(p.name)}<small>${p.moons.length} 颗</small></a>${p.moons
      .map((m) => `<a href="../moons/${m.id}/">↳ ${esc(m.name)}<small>${esc(m.en)}</small></a>`)
      .join('')}`
  ).join('');
  const body = `
  <p class="crumb"><a href="../">首页</a> / 天体图鉴</p>
  <h1>天体图鉴<span class="en">FIELD GUIDE</span></h1>
  <p class="tag">太阳系里的每一颗世界，都有自己的档案页。</p>
  <p class="desc">八大行星、冥王星（矮行星）、太阳与 21 颗主要卫星的数据、简介与看点。打开 3D 太阳系观测仪，还能看到它们按真实轨道运行、被同一颗太阳照亮。</p>
  <h2>太阳</h2><div class="toc"><a href="../sun/">太阳<small>SOL</small></a></div>
  <h2>八大行星</h2><div class="toc">${planetsSec}</div>
  ${dwarfs.length ? `<h2>矮行星</h2><div class="toc">${dwarfs.map((p) => `<a href="../planets/${p.id}/">${esc(p.name)}<small>${esc(p.en)}</small></a>`).join('')}</div>` : ''}
  <h2>主要卫星（按母星）</h2><div class="toc">${moonsSec}</div>
  <a class="cta" href="../">打开 3D 太阳系观测仪 →</a>`;
  mkdirSync(join(DIST, 'bodies'), { recursive: true });
  writeFileSync(
    join(DIST, 'bodies', 'index.html'),
    page({
      title: '天体图鉴｜太阳系观测仪 – 八大行星、冥王星、太阳与 21 颗卫星的档案',
      description: '太阳系所有主要天体的文字档案：水星、金星、地球、火星、木星、土星、天王星、海王星、冥王星、太阳与 21 颗卫星的直径、轨道周期、自转与看点。',
      canonicalPath: '/bodies/',
      body,
      depth: 1,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: '天体图鉴',
        url: `${SITE}/bodies/`,
        isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: `${SITE}/` },
      },
    })
  );
  outLinks.unshift({ loc: `${SITE}/bodies/`, priority: '0.7' });
}

/* ---------- sitemap.xml ---------- */
const urls = [
  { loc: `${SITE}/`, priority: '1.0' },
  ...outLinks,
]
  .map(({ loc, priority }) => `  <url><loc>${loc}</loc><lastmod>${TODAY}</lastmod><priority>${priority}</priority></url>`)
  .join('\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
writeFileSync(join(DIST, 'sitemap.xml'), sitemap);

console.log(`[helios-seo] 生成 ${outLinks.length} 个静态页 + sitemap.xml（共 ${outLinks.length + 1} 个 URL）`);