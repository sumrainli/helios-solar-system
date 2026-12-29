import { seek } from './time';
import { extraById, HALLEY_ACCENT, HALLEY_PERIHELION, tracks } from '../data/extended';
import { hasPartialMap, surfaceDetail } from '../scene/coverage';
import { SUN } from '../data/bodies';
import { dom, moonObjects, state } from '../core/state';
import { isCompactLayout, startFlight } from '../camera/camera';
import { formatNumber, hexToRgbString } from '../core/utils';
import { hiResBadgeText, hiResStatusFor } from '../scene/highres';
import type { Body } from '../types';

function addStat(label: string, value: string, note = '', opts: { retro?: boolean } = {}): void {
  const wrap = document.createElement('div');
  wrap.className = 'stat';
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  if (opts.retro) {
    const flag = document.createElement('span');
    flag.className = 'retro';
    flag.textContent = '逆行';
    dd.appendChild(flag);
  }
  if (note) {
    const small = document.createElement('small');
    small.textContent = note;
    dd.appendChild(small);
  }
  wrap.append(dt, dd);
  dom.statsGrid.appendChild(wrap);
}

function setDetailAccent(hex: string): void {
  dom.detail.style.setProperty('--accent', hex);
  dom.detail.style.setProperty('--accent-rgb', hexToRgbString(hex));
}

function resetDetailBlocks(): void {
  dom.detail.classList.remove('long-title');
  dom.statsGrid.hidden=false;
  dom.statsGrid.innerHTML = '';
  dom.moonList.innerHTML = '';
  dom.detailTag.hidden = false;
  dom.detailHighlight.hidden = false;
  dom.moonSection.hidden = false;
  dom.parentCard.hidden = true;
  dom.moonEmpty.hidden = true;
  dom.moonList.hidden = false;
  dom.detailScroll.scrollTop = 0;
  dom.parentCard.dataset.parentId = '';
  dom.detail.classList.remove('is-moon', 'is-star');
  if (dom.detailModel) {
    dom.detailModel.hidden = true;
    dom.detailModel.textContent = '';
    dom.detailModel.dataset.state = '';
  }
}

function setModelBadge(moonId: string): void {
  const el = dom.detailModel as HTMLElement | null;
  if (!el) return;
  const text = hiResBadgeText(moonId);
  if (!text) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.dataset.state = hiResStatusFor(moonId);
  el.textContent = text;
}

function setDescription(id: string, text: string): void {
  dom.detailDesc.textContent = text;
  if (!hasPartialMap(id) || (id === 'deimos' && hiResStatusFor(id) === 'ready')) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'surface-toggle';
  const sync = () => {
    toggle.textContent = surfaceDetail.value ? '部分区域为示意纹理 · 查看原图' : '原始贴图 · 开启示意纹理';
  };
  toggle.onclick = () => {
    surfaceDetail.value = 1 - surfaceDetail.value;
    sync();
  };
  sync();
  dom.detailDesc.appendChild(toggle);
}

function renderDetail(body: Body): void {
  resetDetailBlocks();
  dom.detailFoot.textContent = body.type === 'moon'
    ? '卫星轨道与大小为示意，详情列出平均距离和实际直径。'
    : state.mode === 'real'
      ? '行星轨道按天文单位展开，天体大小另用比例尺。'
      : '轨道间距已压缩，太阳缩小，部分小天体放大。';

  if (body.type === 'star') {
    dom.detail.classList.add('is-star');
    setDetailAccent('#efc27c');
    dom.detailIndex.textContent = '00';
    dom.detailKind.textContent = '恒星';
    dom.detailSymbol.textContent = '☉';
    dom.detailName.textContent = '太阳';
    dom.detailEn.textContent = 'SOL';
    dom.detailTag.textContent = SUN.tagline;
    dom.detailDesc.textContent = SUN.desc;
    dom.detailHighlight.textContent = '太阳核心每秒把约 6 亿吨氢聚变成氦，其中约 400 万吨转化为能量。';
    addStat('直径', '1,392,700 km', '地球的 109 倍');
    addStat('表面温度', '5,505 °C', '有效温度约 5,772 K');
    addStat('自转周期', '25.4 天', '赤道自转周期');
    addStat('年龄', '约 46 亿年', '主序星阶段');
    addStat('质量占比', '99.86%', '占太阳系总质量');
    addStat('光谱类型', 'G2V', '黄矮星');
    dom.moonSection.hidden = true;
    return;
  }

  if (body.type === 'planet') {
    const p = body.data;
    setDetailAccent(p.color);
    dom.detailIndex.textContent = p.index;
    const extra = extraById.get(body.id);
    if (extra) {
      dom.detail.classList.toggle('long-title',p.name.length>=5);
      dom.statsGrid.hidden=extra.craft&&!tracks[p.id];
      dom.detailKind.textContent=extra.category;
      dom.detailSymbol.textContent=p.symbol;
      dom.detailName.textContent=p.name;
      dom.detailEn.textContent=p.en.toUpperCase();
      dom.detailTag.textContent=extra.craft?'航天器结构示意':'近似轨道 · 艺术化表面';
      dom.detailDesc.textContent=p.desc;
      if (p.id === 'halley') {
        setDetailAccent(HALLEY_ACCENT);
        dom.detailIndex.textContent = '1P';
        const replay = document.createElement('button');
        replay.type = 'button';
        replay.className = 'surface-toggle';
        replay.textContent = '回看 1986 年近日点与彗尾';
        replay.onclick = () => {
          seek(HALLEY_PERIHELION);
          // 等模拟更新到近日点后，从当前朝向平滑移到能看清彗尾的侧面。
          requestAnimationFrame(() => {
            if (state.focus === body && state.simTime === HALLEY_PERIHELION) startFlight(body, 1.25, body);
          });
        };
        dom.detailDesc.append(replay);
      }
      dom.moonSection.hidden=true;
      dom.detailHighlight.textContent=extra.craft ? tracks[p.id]?'JPL Horizons 日心轨迹，每 30 天取样，采样点之间线性插值。':'模型和轨道尺寸经过放大，仅作运行原理演示。':'按 JPL 瞬时轨道要素推演，形状与颜色为示意，远离参考历元时误差增大。';
      if (!extra.craft) {
        addStat('等效直径',p.radiusKm*2+' km');
        addStat('公转周期',(p.periodDays/365.25).toFixed(2)+' 年');
        addStat('轨道半长轴',p.au.toFixed(2)+' AU');
        addStat('轨道倾角',extra.elements![2].toFixed(2)+'°');
        if(p.rotationDays) addStat('自转周期',(p.rotationDays*24).toFixed(2)+' 小时');
        addStat('偏心率',extra.elements![0].toFixed(3));
      } else if (tracks[p.id]) {
        const t=tracks[p.id];
        const day=(jd:number)=>new Date((jd-2440587.5)*86400000).toISOString().slice(0,10);
        addStat('轨迹起点',day(t.jd));
        addStat('轨迹终点',day(t.jd+30*(t.xyz.length-1)));
      }
      return;
    }
    dom.detailKind.textContent = p.dwarf ? '矮行星' : '行星';
    dom.detailSymbol.textContent = p.symbol;
    dom.detailName.textContent = p.name;
    dom.detailEn.textContent = p.en;
    dom.detailTag.textContent = p.tagline;
    setDescription(p.id, p.desc);
    dom.detailHighlight.textContent = p.highlight;
    if (p.id === 'earth') dom.detailFoot.textContent = '夜光来自 NASA 2016 年合成图，云层移动与大气辉光为模拟效果。';
    if (p.id === 'saturn') dom.detailFoot.textContent = '光环和土星互相投影，阴影随模拟太阳方向变化。';

    const diameter = Math.round(p.radiusKm * 2);
    const earthRatio = diameter / 12742;
    addStat('轨道半长轴', `${p.au.toFixed(3)} AU`, `约 ${(p.au * 149.6).toFixed(1)} 百万公里`);
    addStat(
      '赤道直径',
      `${formatNumber(diameter)} km`,
      p.id === 'earth' ? '1 个地球直径' : `地球的 ${earthRatio.toFixed(2)} 倍`
    );

    const years = p.periodDays / 365.256;
    if (p.periodDays < 500) {
      addStat('公转周期', `${p.periodDays.toFixed(2)} 天`, '绕太阳一周');
    } else {
      addStat('公转周期', `${years.toFixed(2)} 年`, `${formatNumber(Math.round(p.periodDays))} 个地球日`);
    }

    const rot = Math.abs(p.rotationDays);
    const rotValue = rot < 2 ? `${(rot * 24).toFixed(1)} 小时` : `${rot.toFixed(1)} 天`;
    const rotNote = p.rotationDays < 0 ? '逆向自转，与多数行星相反' : '相对恒星自转一周';
    addStat('自转周期', rotValue, rotNote, { retro: p.rotationDays < 0 });

    const tempNote = ['jupiter', 'saturn', 'uranus', 'neptune'].includes(p.id)
      ? '云顶 / 1 bar 层平均'
      : '表面平均温度';
    addStat('平均温度', `${p.tempC} °C`, tempNote);
    addStat(
      '已知卫星',
      `${p.moonCount} 颗`,
      p.moonCount === 0
        ? '无天然卫星'
        : p.moonCount === p.moons.length
          ? '主要卫星已全部列出'
          : `下方展示 ${p.moons.length} 颗主要卫星`
    );

    const tiltNote = p.id === 'uranus'
      ? '几乎“躺着”自转'
      : p.id === 'venus'
        ? '几乎倒立着自转'
        : p.id === 'pluto'
          ? '几乎“倒立”着自转'
          : '相对轨道面法线';
    addStat('转轴倾角', `${p.tiltDeg.toFixed(2)}°`, tiltNote);
    addStat('轨道速度', `${p.orbitalSpeed.toFixed(1)} km/s`, '相对太阳的平均速度');

    dom.moonSection.hidden = false;
    dom.moonCountLabel.textContent = `${p.moons.length} / ${p.moonCount} 颗`;

    if (p.moons.length === 0) {
      dom.moonEmpty.hidden = false;
      dom.moonList.hidden = true;
    } else {
      dom.moonEmpty.hidden = true;
      dom.moonList.hidden = false;
      p.moons.forEach((m) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'moon-chip';
        chip.dataset.id = m.id;
        chip.title = `${m.name} · ${m.en}`;
        const dot = document.createElement('i');
        dot.style.setProperty('--moon-c', m.color);
        const text = document.createElement('span');
        text.textContent = m.name.split(' · ')[0];
        chip.append(dot, text);
        // 点击由 events.ts 委托处理
        dom.moonList.appendChild(chip);
      });
    }
    // 冥王星：提示按需加载的 NASA 高精度模型
    setModelBadge(p.id);
    return;
  }

  // 卫星
  const m = body.data;
  const parent = body.parent;
  dom.detail.classList.add('is-moon');
  setDetailAccent(parent.data.color);
  dom.detailIndex.textContent = parent.data.index;
  dom.detailKind.textContent = '主要卫星';
  dom.detailSymbol.textContent = '☾';
  dom.detailName.textContent = m.name;
  dom.detailEn.textContent = m.en;
  dom.detailTag.textContent = `环绕${parent.data.name}运行`;
  setDescription(m.id, m.desc);
  dom.detailHighlight.textContent = m.id === 'moon'
    ? '月球几乎总以同一面朝向地球。这里演示明暗变化，月相未经当天的观测数据校准。'
    : `它被${parent.data.name}的引力潮汐锁定，始终以同一面朝向母星。`;

  const period = Math.abs(m.periodDays);
  addStat(
    '平均直径',
    `${formatNumber(Math.round(m.radiusKm * 2))} km`,
    m.id === 'moon' ? '地球唯一的天然卫星' : `约地球月球的 ${(m.radiusKm / 1737.4).toFixed(2)} 倍`
  );
  addStat(
    '公转周期',
    period < 1 ? `${(period * 24).toFixed(1)} 小时` : `${period.toFixed(2)} 天`,
    `绕${parent.data.name}一周`
  );
  addStat('距母星距离', `${formatNumber(Math.round(m.distKm))} km`, '轨道平均距离');
  addStat('轨道方向', m.periodDays < 0 ? '逆行' : '顺行', '潮汐锁定 · 同步自转');

  dom.moonSection.hidden = true;
  dom.parentCard.hidden = false;
  dom.parentCard.dataset.parentId = parent.id;
  dom.parentOrb.style.setProperty('--orb', parent.data.color);
  dom.parentName.textContent = parent.data.name;

  // 月球 / 火卫一 / 火卫二：提示按需加载的 NASA 高精度模型
  setModelBadge(m.id);
}

/** 供事件委托使用：按 id 找到卫星对象 */
export function findMoon(id: string) {
  return moonObjects.get(id);
}


/* ---------- 手机端的底部抽屉：收起为小卡片 / 展开完整内容 ---------- */

/** 用户对紧凑布局详情面板的偏好：true = 收起（小卡片，默认），false = 展开（完整内容可滚动） */
let detailPeek = true;
let lastCompactLayout = isCompactLayout();

function syncDetailToggle(): void {
  const peek = dom.detail.classList.contains('is-peek');
  const toggle = dom.detailToggle as HTMLButtonElement | null;
  const label = dom.detailToggleText as HTMLElement | null;
  if (toggle) {
    toggle.setAttribute('aria-expanded', peek ? 'false' : 'true');
    toggle.setAttribute('aria-label', peek ? '展开详情' : '收起详情');
  }
  if (label) label.textContent = peek ? '详情' : '收起';
  const close = dom.detailClose as HTMLButtonElement | null;
  if (close) {
    // 手机端展开状态下，× 是「收起」；收起状态（或桌面端）才是「关闭详情并返回全景」
    const text = isCompactLayout() && !peek ? '收起介绍' : '关闭详情并返回全景';
    close.setAttribute('aria-label', text);
    close.setAttribute('title', text);
  }
}

function paintDetailPeek(peek: boolean): void {
  dom.detail.classList.toggle('is-peek', peek);
  syncDetailToggle();
}

export function isDetailPeek(): boolean {
  return dom.detail.classList.contains('is-peek');
}

/** 收起 / 展开（仅手机紧凑布局；桌面端始终完整显示） */
export function setDetailPeek(peek: boolean, animate = true): void {
  if (!isCompactLayout()) {
    paintDetailPeek(false);
    return;
  }
  detailPeek = peek;
  if (isDetailPeek() === peek) {
    syncDetailToggle();
    return;
  }
  const el = dom.detail as HTMLElement;
  const h0 = el.getBoundingClientRect().height;
  paintDetailPeek(peek);
  if (peek) dom.detailScroll.scrollTop = 0;
  const h1 = el.getBoundingClientRect().height;
  if (animate && !state.reducedMotion && Math.abs(h1 - h0) > 0.5) {
    // 高度平滑过渡；动画结束后自动回到 auto 高度，不干扰后面的布局测量
    el.animate(
      [{ height: `${h0}px` }, { height: `${h1}px` }],
      { duration: 340, easing: 'cubic-bezier(0.22, 0.75, 0.22, 1)' }
    );
  }
}

export function toggleDetailPeek(): void {
  setDetailPeek(!isDetailPeek());
}

/** 窗口尺寸 / 方向变化后调用：离开紧凑布局强制展开，进入紧凑布局默认收起 */
export function syncDetailLayout(): void {
  const compact = isCompactLayout();
  if (compact === lastCompactLayout) return;
  lastCompactLayout = compact;
  if (compact) {
    detailPeek = true;
    paintDetailPeek(true);
  } else {
    paintDetailPeek(false);
  }
}

/** 退出聚焦后重置：下次打开详情默认从小卡片开始 */
export function resetDetailPeek(): void {
  detailPeek = true;
  if (isCompactLayout()) paintDetailPeek(true);
}

export function showDetail(body: Body): void {
  renderDetail(body);
  // 桌面端始终完整显示；手机端按偏好（默认收起的小卡片）
  paintDetailPeek(isCompactLayout() ? detailPeek : false);
}
