# HELIOS · 太阳系观测仪

一个可交互的 3D 太阳系：八大行星、冥王星（矮行星）、哈雷彗星与二十一颗主要卫星，按真实轨道周期运行，在同一颗恒星的光里明暗交替。

## 技术栈

- **Vite 8** + **TypeScript**（严格模式，`tsc --noEmit` 参与构建）
- **Three.js r169**（WebGL2，npm 依赖）
- 原生 TS 操作 HUD（DOM 覆盖层），不引入前端框架
- 全景只等待 11 张基础贴图。其余 21 张卫星贴图按系统解码，首帧之后注册 Service Worker，仍保留完整的基础资源离线缓存。
- 聚焦时才升级高清贴图。桌面端最多保留最近两个系统的高清图，小屏或低配设备保留一个，离开时优先释放较早的高清资源。切回基础图无需重新下载。若原图缺失，则保留唯一可用的替代图。
- 卫星贴图：全部 21 颗主要卫星都使用 NASA 3D Resources / USGS Astrogeology 的实拍等距圆柱地图（已转 1024×512 WebP 放在 `public/textures/moons/`）；部分卫星与冥王星影像覆盖不全。coverage.ts 在估计的低覆盖区域叠加程序化示意纹理，可在详情切回原图，选择在当前会话中共用。该效果不代表真实地貌。
- 贴图与模型放在 `public/`（全景先加载 11 张贴图，进入对应系统时加载卫星贴图，NASA 高精度模型按需加载）
- PWA：`manifest.webmanifest` + 自研 Service Worker（构建时由 `vite.config.ts` 自动生成 `dist/sw.js` 并注入预缓存清单与内容哈希版本号）——可安装到桌面 / 主屏幕，首屏资源离线可用
- 加载页进度条：脚本尚未下载完时显示流光动画；初始化后 0–6% 为引擎准备，6–90% 按全景贴图逐张计数，92–98% 组装场景，首帧渲染后到 100% 并淡出。每张贴图解码后立即 `initTexture` 上传 GPU，进度包含这一步、首帧也不卡

## 快速开始

```bash
npm install
npm run dev        # http://127.0.0.1:4173
npm run build      # 类型检查 + 生产构建到 dist/
npm run preview    # 预览 dist/（同样在 4173 端口）
```

> `dist/` 使用相对路径（`base: './'`），可直接部署到任意静态服务器或子路径下。

## 目录结构

```
├─ index.html
├─ public/
│  ├─ icons/             PWA 图标（192 / 512 / maskable-512 / apple-touch-icon 180）
│  ├─ manifest.webmanifest  PWA 清单（standalone 全屏、暗色主题）
│  ├─ textures/          2K WebP 基础贴图 + hi_*.webp 桌面高分辨率（8K/4K）+ hi4_*.webp 手机按需 4K
│  └─ models/            按需加载的 NASA 高精度模型（moon / phobos / deimos / pluto / charon）
├─ src/
│  ├─ main.ts            入口：初始化、主循环
│  ├─ types.ts           天体 / 状态 / 飞行类型
│  ├─ data/bodies.ts     天体数据（NASA 行星事实表、卫星表）
│  ├─ core/
│  │  ├─ constants.ts    视觉尺度常量
│  │  ├─ state.ts        全局状态、DOM 缓存、运行时引用
│  │  ├─ utils.ts        数值 / 颜色 / 格式化小工具
│  │  ├─ scale.ts        距离与半径的视觉换算
│  │  ├─ time.ts         本地时间校验、模拟时钟和时间轴范围
│  │  └─ orbit.ts        开普勒轨道推进（偏心率 / 倾角可开关）、自转、卫星公转
│  ├─ scene/
│  │  ├─ snapshot.ts     按当前画幅分块渲染高清 PNG
│  │  ├─ setup.ts        渲染器、相机、OrbitControls、灯光、几何体
│  │  ├─ sky.ts          星空点云与星云
│  │  ├─ sun.ts          太阳着色器、光晕
│  │  ├─ textures.ts     贴图加载
│  │  ├─ moonTextures.ts 程序化卫星贴图（未实拍卫星的兜底）
│  │  ├─ planets.ts      行星 / 卫星 / 光环 / 大气 / 云层
│  │  └─ highres.ts      月球、火卫一、火卫二、冥王星、冥卫一按需高精度模型
│  ├─ camera/camera.ts   全景 / 聚焦机位、飞行、视图偏移
│  ├─ ui/
│  │  ├─ labels.ts       标签投影与碰撞避让
│  │  ├─ detail.ts       详情面板
│  │  ├─ loader.ts       加载页进度条
│  │  ├─ observe.ts      沉浸观测、工具栏与截图操作
│  │  ├─ time.ts         日期定位、可拖动时间轴、方向与流速
│  │  └─ hud.ts          行星索引、说明弹窗
│  ├─ pwa/
│  │  ├─ register.ts     Service Worker 注册（仅生产构建）
│  │  └─ sw.template.js  Service Worker 模板（构建时注入版本号与预缓存清单）
│  ├─ interaction/
│  │  ├─ picking.ts      射线拾取、tooltip、聚焦可见性
│  │  ├─ navigation.ts   选中 / 返回 / 尺度切换
│  │  └─ events.ts       指针与界面事件、resize
│  ├─ styles/style.css   视觉样式
│  └─ assets/fonts/      本地 woff2 字体
```

## 光照与深空演示

- 地球云影由日照射线与旋转云层相交计算，透明度梯度模拟云层起伏。用日间底图的颜色近似海面范围，无实时气象请求。
- 太阳日珥和日冕、木星差速云带和大红斑为加速的示意动画。暂停或开启减少动态效果时停止这些附加动画，天体自转仍由模拟日期决定。
- 土星环与投影共用环图的透明度对比曲线，远景降低细节以减少闪烁。
- 小行星带与柯伊伯带采用固定种子的示意粒子，按模拟时间运行，随轨道间距切换而缩放。银河与星点背景不对应观测星表。

## 高精度模型（按需加载）

火卫一和火卫二从首次可见起使用 NASA 模型的轻量采样网格。进入火星系统时同步请求两颗卫星的完整模型，近景与火星视角共用同一实例。更新 GLB 后运行 `node scripts/mars-moon-shapes.mjs` 重新采样。

| 天体 | 来源 | 面数 | 文件 |
|---|---|---|---|
| 月球 | NASA SVS「Moon 3D Models for Web」（LRO 数据） | 23,232 | `public/models/moon.glb`（13 MB） |
| 火卫一 | NASA 3D Resources（JPL） | 32,040 | `public/models/phobos.glb`（3.7 MB） |
| 火卫二 | NASA 3D Resources（JPL） | 32,512 | `public/models/deimos.glb`（1.5 MB） |
| 冥王星 | NASA 3D Resources（新视野号数据） | 20,448 | `public/models/pluto.glb`（6.7 MB） |
| 冥卫一 | NASA 3D Resources（新视野号数据） | 5,184 | `public/models/charon.glb`（0.46 MB） |

- 月球、冥王星与冥卫一在单独聚焦时加载，详情面板底部会显示「NASA 高精度模型加载中 → 已启用」。
- 加载完成后，模型会归一化到该天体的视觉半径并挂到原来的位置（卫星挂轨道节点、行星挂自转倾角组），基础网格隐藏。
- 加载失败时保留基础网格，火卫一和火卫二仍为不规则外形。
- 其余卫星使用球体与基础贴图，加载失败时用程序化纹理兜底。

## PWA（可安装 / 离线）

- `public/manifest.webmanifest`：`display: standalone`（独立窗口全屏启动）、`theme_color / background_color` 为站点深色、`start_url: "./"`（相对路径，子目录部署也可用）；图标 192 / 512 / maskable-512（内容缩在安全区内）+ `apple-touch-icon` 180
- `index.html`：`apple-mobile-web-app-*` meta（iOS 主屏幕全屏、黑色状态栏）；图标与 manifest 用根路径引用，Vite 构建时自动改写为 `./…`
- `dist/sw.js` 由 `vite.config.ts` 的 `heliosServiceWorker()` 在构建结束时生成：
  - **预缓存 44 个文件（约 5.4 MB）**：`index.html`、manifest、图标、`assets/*`（JS/CSS/字体）、32 张 2K 基础贴图；`hi_*.webp` / `hi4_*.webp`（8K/4K 与手机按需 4K）与 `models/*.glb` 太大不预缓存
  - **版本号** = SW 模板 + 全部预缓存文件内容的 SHA-256 前 10 位（`helios-xxxxxxxxxx`），每次发布自动变化；激活时清理旧版本缓存
  - **导航请求**：网络优先（拿到最新 HTML），断网回退到预缓存的 `index.html`
  - **静态资源**：缓存优先；未预缓存的 `hi_*.webp`、`hi4_*.webp`、`models/*.glb` 首次取回后进入 `helios-runtime` 运行时缓存（最多 64 条），之后离线也能看高精度贴图 / 模型
  - 缓存响应写入前去掉 `Vary` 头、匹配时 `ignoreVary`（Vite preview 的 `Vary: Origin` 会让模块脚本 `crossorigin` 请求匹配失败）
  - 安装时只有 `index.html` 强制 `cache: 'reload'`，其余走 HTTP 缓存，首次访问不会被重复下载 4 MB
  - `skipWaiting` + `clients.claim` 即时接管；`updateViaCache: 'none'` 让浏览器每次都向网络确认 `sw.js` 是否更新
  - 只在生产构建注册（`import.meta.env.PROD`），dev 模块请求（`/src/`、`/node_modules/`、`/@…`）不拦截
- 安装方式：Chrome / Edge 地址栏「安装」图标或菜单「安装应用」；Android Chrome 菜单「添加到主屏幕」；iOS Safari 分享 → 「添加到主屏幕」

## 数据与许可

- 轨道 / 物理数据：NASA Planetary Fact Sheet、NASA Moon Pages（卫星计数截至 2026 年 8 月：土星 293、木星 115、天王星 29、海王星 16、火星 2、地球 1、冥王星 5）。
- 轨道位置：JPL《Approximate Positions of the Planets》近似轨道要素（Standish，1800–2050 年有效；八大行星用 Table 1，冥王星用 Table 2），解开普勒方程，含偏心率、轨道倾角、升交点与近日点。
- 地球夜光使用 [NASA Earth Observatory / Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) 的 3600×1800 彩色年度合成图，进入地月系统时加载。着色器提取亮区并按太阳高度调节亮度。云层使用固定影像，大气边缘散射、晨昏色、土星与环的相互投影为几何近似，均未接入实时遥感。
- 贴图：Solar System Scope（CC BY 4.0，基于 NASA 影像与高程数据）；冥王星、冥卫一贴图取自 NASA 新视野号（随官方 glTF 模型提供）。
- 模型：NASA SVS（月球 LRO）、NASA 3D Resources（火卫一、火卫二、冥王星、冥卫一）。
- 简化说明：行星轨道为 J2000 黄道面上的二体开普勒轨道，未计入行星间引力摄动与岁差；关闭顶栏「偏心率 / 轨道倾角」后回到共面圆近似。卫星轨道按母星赤道面圆轨道近似，只收录主要代表。行星 / 太阳半径与轨道距离各自按同一比例尺换算，但「尺寸 : 距离」的全局比例统一放大了约 53 倍（否则行星不足 1 像素），两种模式一致。

## 交互

- 拖拽旋转 / 滚轮缩放，点击行星、卫星、彗星或标签聚焦。
- **哈雷彗星** · 主画面常驻浅蓝色逆行轨道，可从标签或底部索引进入近景，点击「回看 1986 年近日点与彗尾」定位并暂停。行星的偏心率和轨道倾角开关不改变彗星轨道。观测压缩时保留日心方向，将近、远日点分别映射到 28、123 单位。真实间距使用原始轨道要素。彗尾按日心距离渐显，形态与亮度为示意。
- 点击右上角相机或按 `H` 进入沉浸观测。画面平滑居中，保留当前角度、距离和模拟时间。可拖动、缩放、暂停或切换轨道线，轻点画面显隐工具栏。按 `Esc` 或点击「退出」回到原界面。
- 沉浸模式下按 `P` 或点「高清截图」保存无界面 PNG，文件名含天体和本地模拟时刻。按当前画幅分块重绘，长边 3840 像素，资源受限时尝试 1920 像素。图片在浏览器内生成。
- 点底栏日期打开**时间穿梭**。输入本地日期和时间后点「定位」，或按 24 小时、1 年（365 天）、全部三个跨度拖动时间轴。手动定位和到达 1800–2050 年的边界时自动暂停。
- 正放或倒放时，每秒可模拟 1 秒、1 分钟、1 小时、1 天、7 天、30 天或 365 天。点击「实时」或「回到现在」恢复系统时钟。太阳日珥与木星风暴等装饰动画随暂停定格，播放时独立演示。
- 顶部「偏心率 / 轨道倾角」开关（默认关闭，关闭时为共面正圆近似）与「观测压缩 / 真实间距」切换
- 「真实间距」按 1 AU = 360 单位线性展开。行星半径相对轨道距离放大约 53 倍。卫星轨道按母星半径的示意倍数绘制，小卫星设最小半径。亚像素行星在全景中另有星点标记。
- 轨道线与行星位置共用模拟日期下的椭圆变换。切换偏心率与倾角时平滑过渡，月球按星历校准地心日月黄经差与黄纬，其余卫星初相位仅用于演示。
- 「观测压缩」的观感处理：太阳缩到 13 单位（仍大于木星 9.0）、轨道压缩（水星 24 → 海王星 114 → 冥王星 132）、明显小于地球的行星幂律放大（水星 ×1.40、火星 ×1.25、冥王星 ×1.55，其余为 1）、行星屏幕半径下限 1.8px（随尺度过渡归零）；与真实间距切换时这些处理以 1.15s 平滑过渡
- 左上角返回按钮 / `Esc` 逐级返回：卫星 → 母星，行星 / 太阳 → 全景
- 镜头按取景距离与横移量联动缩放，跨天体时先拉远再靠近，使用五次平滑缓动。卫星进出前采样母星周围的绕行路径，行星始终留在场景内，可直接点击背景行星切换目标。全景轨道线与标签随镜头淡入淡出，上一组卫星保留到飞行结束。
- 空格暂停 / 继续
- 聚焦行星后，通过详情面板的卫星胶囊切换卫星

## 探索与设置

点击右上角的指南针即可在主画面探索，桌面和手机横屏的工具靠右，手机竖屏的工具位于底栏上方。可以随时旋转、缩放，直接点选星体、标签或底部索引。再次点击指南针或按 Esc 收起工具。「关于本图」在观测设置中。

- **观测设置** · 自动、流畅、高清、极致四档。自动模式根据持续帧率逐级调节，流畅使用基础图，高清按需加载最高 4K，极致在大屏且硬件允许时最高 8K。偏好保存在本机。全屏在支持的浏览器中可用，水印默认关闭。分享链接记录定格时刻、目标、相对机位、尺度、偏心率与倾角。
- **天体对比** · 点选星体加入或移出对比，主画面标记位置，工具区按实际直径等比排列 2–6 个天体，可按尺寸排序、调整缩放或相对地球查看。质量由 GM 换算，重力和体积为球体近似，同步自转为卫星估值。缺少可靠数据时显示「—」。
- **光速旅行与巡航** · 依次点选光速旅行的起终点，主画面连线和光点演示方向。巡航可点选起始站。行星和地月的位置使用星历，其他卫星采用平均距离与演示相位，小天体使用二体近似。按出发瞬间的中心距离和指定光速倍数计算时长，镜头路径为示意。巡航覆盖太阳、八大行星和冥王星，沿途显示知识字幕，支持循环、跳站和暂停。
- **深空图鉴** · 新增 4 颗矮行星、3 颗小行星、哈雷彗星、3 艘深空探测器、国际空间站、韦布和日球层至奥尔特云的对数标尺。全景标出自然天体，点选后跟随目标，收起探索可查看详情。外形与颜色均为示意。国际空间站和韦布无实时轨迹。
- **天象回放** · 11 组天象，拖动时间轴同步更新主画面和观测图。退出预览恢复原时间，也可保留时刻并靠近相关天体。日食在食甚地点计算，月食及凌日采用地心投影。主画面有视觉缩放，不能用于食甚预报。月相及四季采用模拟年份。
- **出生星图** · 本机输入日期、时间和可选署名，主画面同步预览行星位置，导出画面按日心投影绘制等距轨道。输出 1800 × 2400 海报、1440 × 2560 壁纸或约 8 秒无声动画。动画依赖浏览器 Canvas 和 MediaRecorder 支持，使用 WebM 或 MP4。不会把生日与署名发给服务端。

### 星历与轨道来源

- [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy) 提供星历、食与凌日搜索，许可见 public/astronomy-license.txt。
- [JPL 行星物理参数](https://ssd.jpl.nasa.gov/planets/phys_par.html)、[卫星物理参数](https://ssd.jpl.nasa.gov/sats/phys_par/)和 [SBDB](https://ssd-api.jpl.nasa.gov/doc/sbdb.html) 提供对比与小天体数据。小天体按瞬时轨道要素做二体推演，偏离历元越远误差越大。哈雷彗星采用 1986-02-09 的 Horizons 要素。
- [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html) 轨迹数据在 src/data/probes.json。目标编号 −31、−32、−98，以太阳为原点，黄道 J2000，位置按 AU 换轴为 (x,z,−y)。旅行者从 1977-10-01、新视野号从 2006-02-01 起每 30 天采样，分别到 2050-12-07 和 2049-12-12。采样区间外使用端点并注明。远期值为预测，不能用于导航。
- 运行 `node --test tests/*.test.mjs` 执行轨道、画质、截图、星历和交互相关的单元测试。需支持 TypeScript 类型擦除和 module.registerHooks 的 Node.js 版本。

## SEO（搜索引擎收录）

- 首页 `<head>`：`canonical`、`keywords`、`robots`、`og:*`、`twitter:card`、`JSON-LD`（WebApplication）；`<title>` 保持“太阳系观测仪 · HELIOS”不变；`<noscript>` 里放了文字版天体图鉴入口（仅禁用 JS 时可见）
- 构建时自动生成静态档案页（纯 HTML、不依赖 JS，供百度等搜索引擎抓取）：
  - `/bodies/` 天体图鉴目录；`/sun/` 太阳；`/planets/<id>/`（水星…海王星、冥王星）；`/moons/<id>/`（21 颗主要卫星），共 32 页
  - 每页含 `title`、`description`、`canonical`、`JSON-LD`、数据表（直径 / 公转 / 自转 / 倾角 / 偏心率…）、简介、主要卫星链接和「在 3D 太阳系观测仪中查看 →」（`/?focus=<id>` 深链，打开即聚焦该天体）
  - 数据直接复用 `src/data/bodies.ts`（脚本 `scripts/seo-pages.mjs` 用 Vite 库模式把数据模块编成临时 ESM 载入），与 3D 应用同源
- `public/robots.txt`（声明 Sitemap 地址）+ 构建生成的 `dist/sitemap.xml`（33 个 URL：首页 + 32 个静态页）
- `npm run build` = `tsc --noEmit && vite build && node scripts/seo-pages.mjs`；`npm run seo` 可单独重生成静态页与 sitemap
- 静态页不进 Service Worker 预缓存（仍是 44 个首屏文件），不影响主站加载

### 百度普通收录 · API 主动推送

- `scripts/baidu-push.mjs`：读取 `dist/sitemap.xml`（没有则读线上 sitemap），按优先级（首页 → 行星 → 太阳 / 图鉴 → 卫星）把**还没推过**的 URL 推给百度普通收录 API；每日配额用完（`{"error":400,"message":"over quota"}`）会自动停下，第二天继续。已推记录在 `.baidu-push-state.json`（只有 URL 和日期，无敏感信息）；`--dry-run` 可先看会推什么
- token 不进代码：本地读环境变量 `BAIDU_PUSH_TOKEN` 或 `.baidu-token` 文件（已 gitignore）；线上用 GitHub Actions Secret `BAIDU_PUSH_TOKEN`
- `.github/workflows/baidu-push.yml`：每天北京时间 09:07 自动推送（`workflow_dispatch` 可手动触发），推送状态用 Actions 缓存跨次保留

## 手机适配

- 断点：竖屏 `max-width: 820px`；手机横屏 `(orientation: landscape) and (max-height: 520px)`（与 JS 的 `isCompactLayout()` 一致）
- 竖屏：hero 收成紧凑标题块（只留 eyebrow + 标题 + 一行统计；英文副题、简介、提示隐藏）
- 手机端详情面板是「底部抽屉」：默认**收起成小卡片**（约 130px 高，只显示编号/类型、名称和一行标语）；点「详情」按钮、点卡片任意处或上滑则展开为完整内容（高约 30vh，390×844 手机上约 250px，内容可滚动），点「收起」、下滑（滚到顶部时）或点 × 先把面板收回到小卡片，再点 × 才返回全景；切换卫星时保持展开状态。收起/展开用 340ms 高度动画，3D 画面随之重新居中
- 横屏：顶栏 / hero / 底栏 / 详情都收成单行紧凑版（底栏 50px 单行、9 项索引全部可见，详情为右侧面板）
- 3D 画面不再固定居中：`targetViewShift()` 按实际布局量出「未被文字面板占用的空白矩形」（全景让开 hero 与底栏；聚焦让开底栏 + 底部抽屉 / 右侧面板 + 返回键），用 `setViewOffset(x, y)` 二级视图偏移把画面中心对准空白区中心；飞行中随弧线进度插值
- 标签避让把顶栏、底栏、hero、详情面板与返回键也当作已占用区域；手机布局下聚焦机位约拉远 14%（太阳 20%），星体与土星环不贴边
- 旋转屏幕 / 改变窗口：全景重新取景；聚焦中则按新宽高比重新飞一次聚焦机位

内容由AI生成

---
AIGC:
  Label: "1"
  ContentProducer: 001191340100MA8QP9WJ5400000
  ProduceID: e7089997-4467-4bcf-bd91-f6b666072361:5ea24e31-599e-49d4-9fe8-3c78a6343f39
  ReservedCode1: ""
  ContentPropagator: 001191340100MA8QP9WJ5400000
  PropagateID: e7089997-4467-4bcf-bd91-f6b666072361:5ea24e31-599e-49d4-9fe8-3c78a6343f39
  ReservedCode2: ""
---
