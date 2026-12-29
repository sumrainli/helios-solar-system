import * as A from 'astronomy-engine';
import { Vector3 } from 'three';
import { DEG, STARDATE_MS as DAY } from './constants';
import { extraById } from '../data/extended';

export interface SkyEvent {
  id: string;
  name: string;
  center: number;
  span: number;
  focus: string;
  note: string;
  observer?: A.Observer;
}
const date = (ymd: string) => new Date(ymd + 'T00:00:00Z');
function conjunction() {
  let l = +date('2020-12-18'),
    r = +date('2020-12-25');
  const sep = (ms: number) =>
    A.AngleBetween(
      A.GeoVector(A.Body.Jupiter, new Date(ms), true),
      A.GeoVector(A.Body.Saturn, new Date(ms), true)
    );
  for (let i = 0; i < 32; i++) {
    const h = (r - l) / 3;
    if (sep(l + h) < sep(r - h)) r -= h;
    else l += h;
  }
  return (l + r) / 2;
}

export function skyEvents(year: number): SkyEvent[] {
  const list: SkyEvent[] = [];
  for (const [start, name] of [
    ['2024-01-01', '日全食'],
    ['2023-07-01', '日环食'],
  ]) {
    const e = A.SearchGlobalSolarEclipse(date(start));
    if (e.latitude === undefined || e.longitude === undefined) continue;
    list.push({
      id: e.kind,
      name,
      center: +e.peak.date,
      span: 100 * 60000,
      focus: 'moon',
      observer: new A.Observer(e.latitude, e.longitude, 0),
      note: `从食甚附近的地面观测点（${e.latitude.toFixed(2)}°，${e.longitude.toFixed(2)}°）看，月球${e.kind === 'total' ? '遮住整个日面，外侧的日冕显露出来。' : '视直径较小，日面边缘留下一圈亮环。'}`,
    });
  }
  const eclipse = A.SearchLunarEclipse(date('2025-01-01'));
  list.push({
    id: 'lunar',
    name: '月全食',
    center: +eclipse.peak.date,
    span: 190 * 60000,
    focus: 'moon',
    note: '月球穿过地球本影。地球大气折射的红光仍能抵达月面，图中用红褐色表示本影内的月球。',
  });
  for (const [body, start, name] of [
    [A.Body.Venus, '2012-01-01', '金星凌日'],
    [A.Body.Mercury, '2019-01-01', '水星凌日'],
  ] as const) {
    const t = A.SearchTransit(body, date(start));
    list.push({
      id: body,
      name,
      focus: body.toLowerCase(),
      center: +t.peak.date,
      span: (+t.finish.date - +t.start.date) * 0.62,
      note: '从地心方向看，内行星从太阳与地球之间穿过，投影成一枚很小的暗斑。细圈标记行星位置。',
    });
  }
  const peri = extraById.get('halley')!.elements![5];
  list.push(
    {
      id: 'pair',
      name: '木土大合相',
      center: conjunction(),
      span: 12 * DAY,
      focus: 'jupiter',
      note: '从地球看，木星与土星的方向非常接近。标记已放大，彼此的实际距离依然遥远。中心时刻取两者角距极小值。',
    },
    {
      id: 'line',
      name: '行星排列',
      center: +date('2025-02-28'),
      span: 40 * DAY,
      focus: 'earth',
      note: '七颗行星在地心黄道坐标中的投影。横轴为相对太阳的黄经差，黄纬放大。排列不代表空间共线，也不保证同地肉眼可见。',
    },
    {
      id: 'mars',
      name: '火星冲日',
      center: +A.SearchRelativeLongitude(A.Body.Mars, 0, date('2025-01-01')).date,
      span: 100 * DAY,
      focus: 'mars',
      note: '黄道面俯视图。地球从内圈追上火星，太阳和火星分居地球天空的相反方向。',
    },
    {
      id: 'comet',
      name: '哈雷彗星回归',
      center: +A.AstroTime.FromTerrestrialTime(peri - 2451545).date,
      span: 135 * DAY,
      focus: 'halley',
      note: '从彗星轨道面上方观察 1986 年近日点前后的运动。彗尾大致背离太阳，长度与亮度为示意。',
    },
    {
      id: 'seasons',
      name: year + ' · 四季',
      center: (Date.UTC(year, 0, 1) + Date.UTC(year + 1, 0, 1)) / 2,
      span: 181 * DAY,
      focus: 'earth',
      note: '地球自转轴倾斜。太阳直射点在南北回归线之间往返，曲线显示太阳赤纬，北半球与南半球的季节相反。',
    },
    {
      id: 'phase',
      name: year + ' · 月相',
      center: +A.SearchMoonPhase(180, date(year + '-06-01'), 35)!.date,
      span: 15 * DAY,
      focus: 'moon',
      note: '地心视角，北朝上示意。太阳始终照亮月球约一半的表面，地球上看到的亮面比例随日月相对方向改变。',
    }
  );
  return list;
}

export function direction(body: A.Body, d: Date, observer?: A.Observer) {
  const g = A.GeoVector(body, d, true);
  const v = new Vector3(g.x, g.y, g.z);
  if (observer) {
    const o = A.ObserverVector(d, observer, false);
    v.sub(new Vector3(o.x, o.y, o.z));
  }
  return v;
}
export function skyOffset(axis: Vector3, other: Vector3) {
  const z = axis.clone().normalize();
  const x = new Vector3(0, 0, 1).cross(z).normalize();
  const y = z.clone().cross(x);
  return [-Math.atan2(other.dot(x), other.dot(z)) / DEG, -Math.atan2(other.dot(y), other.dot(z)) / DEG];
}
