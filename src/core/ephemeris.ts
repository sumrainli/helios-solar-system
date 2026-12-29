import { Body, EclipticGeoMoon, HelioVector, Illumination, MoonPhase, KM_PER_AU } from 'astronomy-engine';
import { J2000_MS } from '../data/bodies';
import { STARDATE_MS, DEG } from './constants';

let last = NaN;
let phase = { angle: 0, lat: 0, light: 0, name: '', distance: 0 };
export function lunarPhase(ms: number) {
  // 以一秒为缓存粒度，常速播放无需逐帧重复求星历。
  const second = Math.floor(ms / 1000);
  if (second !== last) {
    const date = new Date(ms);
    const angle = MoonPhase(date);
    const moon = EclipticGeoMoon(date);
    const quarter = Math.round(angle / 90);
    const index = Math.abs(angle - quarter * 90) < 5 ? (quarter * 2) % 8 : Math.floor(angle / 90) * 2 + 1;
    const name = ['新月', '娥眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月'][index];
    phase = {
      angle,
      name,
      light: Illumination(Body.Moon, date).phase_fraction,
      lat: moon.lat,
      distance: moon.dist * KM_PER_AU,
    };
    last = second;
  }
  return phase;
}

// 将地心日月黄经差映射到当前画面的太阳方向。用当日黄纬修正轨道面，保留压缩后的展示距离。
export function moonPose(ms: number, sunLongitude: number) {
  const p = lunarPhase(ms);
  const longitude = p.angle * DEG + sunLongitude;
  const node = (125.045 - 0.0529538 * ((ms - J2000_MS) / STARDATE_MS)) * DEG;
  const inc = 5.145 * DEG;
  const anomaly = Math.atan2(Math.sin(longitude - node) / Math.cos(inc), Math.cos(longitude - node));
  const correction = p.lat * DEG - Math.asin(Math.sin(inc) * Math.sin(anomaly));
  return { node, inc, anomaly, correction };
}

export function heliocentric(id: string, date: Date) {
  if (id === 'sun') return [0, 0, 0];
  const v = HelioVector((id[0].toUpperCase() + id.slice(1)) as Body, date);
  const tilt = 23.4392911 * DEG;
  return [v.x, v.z * Math.cos(tilt) - v.y * Math.sin(tilt), -v.y * Math.cos(tilt) - v.z * Math.sin(tilt)];
}
