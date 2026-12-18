import * as THREE from 'three';
import { TAU, mulberry32, type MoonData } from '../data/bodies';
import { hashString, randRange } from '../core/utils';
import { moonTextureCache, rt } from '../core/state';

function softBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rgb: string,
  alpha: number,
  W: number
): void {
  for (const dx of [-W, 0, W]) {
    ctx.save();
    ctx.translate(x + dx, y);
    ctx.scale(1, ry / Math.max(rx, 0.001));
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.55})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawCrater(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  W: number,
  light = true
): void {
  for (const dx of [-W, 0, W]) {
    const cx = x + dx;
    const g = ctx.createRadialGradient(cx - r * 0.25, y - r * 0.25, r * 0.05, cx, y, r);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.32)');
    g.addColorStop(0.62, 'rgba(0, 0, 0, 0.18)');
    g.addColorStop(0.82, light ? 'rgba(255, 250, 240, 0.28)' : 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, y, r, 0, TAU);
    ctx.fill();
  }
}

/** 程序化卫星贴图（未接入实拍贴图的卫星用它兜底） */
export function makeMoonTexture(moon: MoonData): THREE.Texture {
  // 有实拍地图的卫星直接用实拍贴图（现在 21 颗主要卫星全部有）
  const real = rt.textures[moon.id] as THREE.Texture | undefined;
  if (real) return real;
  if (moonTextureCache.has(moon.id)) return moonTextureCache.get(moon.id)!;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(hashString(moon.id) || 1);

  ctx.fillStyle = moon.color;
  ctx.fillRect(0, 0, W, H);

  const lat = ctx.createLinearGradient(0, 0, 0, H);
  lat.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  lat.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  lat.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
  ctx.fillStyle = lat;
  ctx.fillRect(0, 0, W, H);

  const style = moon.style;

  if (style === 'io') {
    const palette = [[217, 127, 42], [179, 66, 42], [244, 224, 130], [150, 147, 66], [252, 234, 160], [106, 70, 44]];
    for (let i = 0; i < 74; i++) {
      const c = palette[Math.floor(rand() * palette.length)];
      softBlob(ctx, rand() * W, rand() * H, 7 + rand() * 34, 6 + rand() * 22, c.join(','), 0.3 + rand() * 0.4, W);
    }
    for (let i = 0; i < 22; i++) {
      softBlob(ctx, rand() * W, rand() * H, 2 + rand() * 5, 2 + rand() * 4, '88, 34, 24', 0.7, W);
    }
    for (let i = 0; i < 12; i++) drawCrater(ctx, rand() * W, rand() * H, 2 + rand() * 4, W, false);
  } else if (style === 'europa') {
    for (let i = 0; i < 46; i++) {
      const c = rand() < 0.5 ? '246, 242, 232' : '164, 156, 146';
      softBlob(ctx, rand() * W, rand() * H, 10 + rand() * 30, 8 + rand() * 24, c, 0.12 + rand() * 0.16, W);
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const startX = rand() * W;
      const startY = rand() * H;
      const len = 28 + rand() * 120;
      const slope = (rand() - 0.5) * 1.5;
      const bend = (rand() - 0.5) * 0.018;
      ctx.strokeStyle = rand() < 0.72 ? 'rgba(137, 86, 62, 0.36)' : 'rgba(255, 252, 244, 0.36)';
      ctx.lineWidth = 0.6 + rand() * 1.5;
      for (const dx of [-W, 0, W]) {
        ctx.beginPath();
        for (let k = 0; k <= 12; k++) {
          const px = startX + dx + (k / 12) * len;
          const py = startY + (k / 12) * len * slope + bend * (k - 6) * (k - 6);
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
  } else if (style === 'titan') {
    for (let i = 0; i < 24; i++) {
      const y = rand() * H;
      const h = 4 + rand() * 15;
      const grad = ctx.createLinearGradient(0, y - h, 0, y + h);
      const c = rand() < 0.5 ? '247, 201, 126' : '146, 92, 44';
      grad.addColorStop(0, `rgba(${c}, 0)`);
      grad.addColorStop(0.5, `rgba(${c}, ${0.08 + rand() * 0.12})`);
      grad.addColorStop(1, `rgba(${c}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, y - h, W, h * 2);
    }
    for (let i = 0; i < 18; i++) softBlob(ctx, rand() * W, rand() * H, 16 + rand() * 36, 9 + rand() * 20, '114, 68, 34', 0.12 + rand() * 0.1, W);
  } else if (style === 'iapetus') {
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(40, 30, 24, 0.86)');
    grad.addColorStop(0.3, 'rgba(48, 37, 29, 0.66)');
    grad.addColorStop(0.53, 'rgba(48, 37, 29, 0.06)');
    grad.addColorStop(1, 'rgba(232, 220, 198, 0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const x = rand() * W;
      const lightSide = x > W * 0.54;
      drawCrater(ctx, x, rand() * H, 1 + rand() * 4.5, W, lightSide);
    }
  } else if (style === 'triton') {
    for (let i = 0; i < 34; i++) {
      const c = rand() < 0.5 ? '213, 178, 160' : '163, 190, 186';
      softBlob(ctx, rand() * W, rand() * H, 9 + rand() * 28, 8 + rand() * 22, c, 0.14 + rand() * 0.2, W);
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 20; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const len = 18 + rand() * 36;
      const slope = (rand() - 0.5) * 1.6;
      ctx.strokeStyle = 'rgba(72, 48, 46, 0.36)';
      ctx.lineWidth = 0.8 + rand() * 1.8;
      for (const dx of [-W, 0, W]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y);
        ctx.lineTo(x + dx + len * 0.4, y + len * slope * 0.3);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 24; i++) drawCrater(ctx, rand() * W, rand() * H, 1 + rand() * 3, W, false);
  } else if (style === 'callisto') {
    for (let i = 0; i < 80; i++) softBlob(ctx, rand() * W, rand() * H, 5 + rand() * 20, 4 + rand() * 14, rand() < 0.5 ? '48, 44, 39' : '128, 120, 107', 0.22, W);
    for (let i = 0; i < 170; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const rr = 0.5 + rand() * 2.2;
      for (const dx of [-W, 0, W]) {
        ctx.fillStyle = `rgba(238, 231, 214, ${0.18 + rand() * 0.38})`;
        ctx.beginPath();
        ctx.arc(x + dx, y, rr, 0, TAU);
        ctx.fill();
      }
    }
    for (let i = 0; i < 36; i++) drawCrater(ctx, rand() * W, rand() * H, 2 + rand() * 7, W, true);
  } else {
    const isIce = style === 'ice';
    const isDark = style === 'darkice';
    const isTerra = style === 'terra' || style === 'crater';
    const isMiranda = moon.id === 'miranda';
    const isPhobos = moon.id === 'phobos' || moon.id === 'deimos';

    if (isTerra) {
      for (let i = 0; i < 58; i++) {
        const light = rand() < 0.5;
        softBlob(ctx, rand() * W, rand() * H, 8 + rand() * 38, 6 + rand() * 24, light ? '224, 216, 200' : '58, 52, 46', 0.13 + rand() * 0.18, W);
      }
      if (isMiranda) {
        for (let i = 0; i < 8; i++) {
          const x = rand() * W;
          const y = H * 0.3 + rand() * H * 0.4;
          ctx.strokeStyle = 'rgba(238, 229, 210, 0.36)';
          ctx.lineWidth = 2 + rand() * 5;
          ctx.beginPath();
          ctx.ellipse(x, y, 16 + rand() * 34, 4 + rand() * 9, rand() * 1.2, 0, TAU);
          ctx.stroke();
        }
      }
    }

    if (isIce || isDark) {
      for (let i = 0; i < 30; i++) {
        const c = isDark ? (rand() < 0.5 ? '46, 44, 42' : '178, 174, 166') : rand() < 0.5 ? '244, 250, 248' : '156, 180, 186';
        softBlob(ctx, rand() * W, rand() * H, 10 + rand() * 32, 8 + rand() * 22, c, isDark ? 0.16 : 0.12 + rand() * 0.1, W);
      }
      if (isIce && (moon.id === 'enceladus' || moon.id === 'tethys')) {
        for (let i = 0; i < 7; i++) {
          const x = rand() * W;
          const y = rand() * H;
          ctx.strokeStyle = 'rgba(126, 170, 200, 0.36)';
          ctx.lineWidth = 1 + rand() * 2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.bezierCurveTo(x + 30, y - 12, x + 62, y + 14, x + 100, y + randRange(rand, -10, 10));
          ctx.stroke();
        }
      }
      if (moon.id === 'umbriel') {
        const gx = W * 0.36;
        const gy = H * 0.42;
        const ring = ctx.createRadialGradient(gx, gy, 3, gx, gy, 18);
        ring.addColorStop(0, 'rgba(246, 240, 224, 0.85)');
        ring.addColorStop(0.45, 'rgba(224, 218, 202, 0.35)');
        ring.addColorStop(1, 'rgba(224, 218, 202, 0)');
        ctx.fillStyle = ring;
        ctx.beginPath();
        ctx.arc(gx, gy, 18, 0, TAU);
        ctx.fill();
      }
    }

    const craterCount = isPhobos ? 58 : isIce ? 36 : 74;
    for (let i = 0; i < craterCount; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const rr = isPhobos ? 2 + rand() * 11 : 1 + rand() * (isIce ? 4 : 6.5);
      drawCrater(ctx, x, y, rr, W, !isDark && !isPhobos);
    }
    if (isPhobos) {
      for (let i = 0; i < 22; i++) softBlob(ctx, rand() * W, rand() * H, 8 + rand() * 24, 6 + rand() * 16, '36, 31, 28', 0.25, W);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(rt.renderer.capabilities.getMaxAnisotropy(), 8);
  moonTextureCache.set(moon.id, tex);
  return tex;
}
