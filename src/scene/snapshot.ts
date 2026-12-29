import { Vector2 } from 'three';
import { rt } from '../core/state';

export function photoSize(width: number, height: number, edge = 3840) {
  const ratio = edge / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)), ratio };
}

// 分块重绘同一帧，限制多重采样缓冲区的峰值占用。边缘留出星点半径，避免切缝。
function renderPhoto(edge: number): HTMLCanvasElement {
  const { renderer, scene, starMaterial } = rt;
  const camera = rt.camera.clone();
  const footprint = rt.sunMaterial?.uniforms.uFootprint;
  const originalFootprint = footprint?.value;
  const size = renderer.getSize(new Vector2());
  const originalRatio = renderer.getPixelRatio();
  const { width, height, ratio } = photoSize(size.x, size.y, edge);
  const photo = document.createElement('canvas');
  photo.width = width;
  photo.height = height;
  const ctx = photo.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('无法创建截图画布');

  const canvas = renderer.domElement;
  const gl = renderer.getContext();
  const margin = Math.max(20, Math.ceil(3 * ratio) + 2); // 日珥粒子直径最大 38px
  const tile = 1280;
  const bufferWidth = Math.min(width, tile) + 2 * margin;
  const bufferHeight = Math.min(height, tile) + 2 * margin;
  const offsetX = (camera.view?.offsetX ?? 0) * ratio;
  const offsetY = (camera.view?.offsetY ?? 0) * ratio;
  try {
    renderer.setDrawingBufferSize(bufferWidth / ratio, bufferHeight / ratio, ratio);
    if (starMaterial) starMaterial.uniforms.uPixelRatio.value = ratio;
    if (footprint) footprint.value = originalFootprint / ratio;
    const stepX = canvas.width - margin * 2;
    const stepY = canvas.height - margin * 2;
    if (stepX <= 0 || stepY <= 0) throw new Error('截图缓冲区不可用');
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        camera.setViewOffset(width, height, offsetX + x - margin, offsetY + y - margin, canvas.width, canvas.height);
        renderer.render(scene, camera);
        if (gl.isContextLost() || gl.drawingBufferWidth !== canvas.width || gl.drawingBufferHeight !== canvas.height) {
          throw new Error('截图超出设备渲染能力');
        }
        const w = Math.min(stepX, width - x);
        const h = Math.min(stepY, height - y);
        ctx.drawImage(canvas, margin, margin, w, h, x, y, w, h);
      }
    }
  } finally {
    if (footprint) footprint.value = originalFootprint;
    if (starMaterial) starMaterial.uniforms.uPixelRatio.value = originalRatio;
    renderer.setDrawingBufferSize(size.x, size.y, originalRatio);
    renderer.render(scene, rt.camera);
  }
  if (document.querySelector<HTMLInputElement>('#watermark')?.checked) {
    const unit = Math.min(width,height)/44;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff2d9cf';
    ctx.font = '500 '+unit+'px Georgia, serif';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = unit/4;
    ctx.fillText('H E L I O S',width-unit*1.6,height-unit*1.5);
  }
  return photo;
}

export async function capturePhoto() {
  for (const edge of [3840, 1920]) {
    let photo: HTMLCanvasElement | undefined;
    try {
      photo = renderPhoto(edge);
      const blob = await new Promise<Blob | null>(resolve => photo!.toBlob(resolve, 'image/png'));
      if (blob) return { blob, width: photo.width, height: photo.height };
    } catch (error) {
      if (edge === 1920 || rt.renderer.getContext().isContextLost()) throw error;
    } finally {
      if (photo) photo.width = photo.height = 0;
    }
  }
  throw new Error('无法生成 PNG');
}
