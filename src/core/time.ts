import { STARDATE_MS } from './constants';
import type { AppState } from './state';

type Clock = Pick<AppState, 'simTime' | 'speed' | 'paused' | 'realtime'>;

export const NORMAL_SPEED = 1 / 86400;
export const TIME_MIN = new Date(1800, 0, 1).getTime();
export const TIME_MAX = new Date(2050, 11, 31, 23, 59, 59).getTime();

// 日期选择器和底栏都使用设备本地时间。拒绝自动进位的日期及夏令时跳过的时刻。
export function localTime(value: string): number | null {
  const match = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match.map(part => Number(part ?? 0));
  const date = new Date(year, month - 1, day, hour, minute, second);
  const ms = date.getTime();
  if (ms < TIME_MIN || ms > TIME_MAX || date.getFullYear() !== year || date.getMonth() !== month - 1 ||
      date.getDate() !== day || date.getHours() !== hour || date.getMinutes() !== minute ||
      date.getSeconds() !== second) return null;
  return ms;
}

export function timelineWindow(center: number, days: number): [number, number] {
  if (!days) return [TIME_MIN, TIME_MAX];
  const span = days * STARDATE_MS;
  const start = Math.max(TIME_MIN, Math.min(Math.floor((center - span / 2) / 1000) * 1000, TIME_MAX - span));
  return [start, start + span];
}

export function tickClock(clock: Clock, dt: number): void {
  if (clock.paused) return;
  if (clock.realtime) {
    clock.simTime = Date.now();
    return;
  }
  // 限制后台恢复后的单帧跳跃，低帧率下仍按实际时间推进。
  clock.simTime += Math.min(dt, 1) * STARDATE_MS * clock.speed;
  if (clock.simTime <= TIME_MIN || clock.simTime >= TIME_MAX) {
    clock.simTime = Math.max(TIME_MIN, Math.min(clock.simTime, TIME_MAX));
    clock.paused = true;
  }
}
