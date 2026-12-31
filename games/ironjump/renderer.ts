import { Frame, Input } from './engine.js';

// Original atlas coordinates in Rust/src/backend/assets.rs, in level data order.
const tiles = [
  [133, 1, 32, 32],   // platform
  [100, 1, 32, 32],   // crate
  [361, 1, 32, 32],   // lift
  [34, 1, 32, 32],    // diamond
  [67, 34, 64, 64],   // exit
  [166, 1, 64, 32],   // trampoline
  [460, 1, 32, 32],   // magnet
  [1, 34, 32, 32],    // boost
];

export async function createRenderer(canvas: HTMLCanvasElement, atlasUrl: string, ballUrl: string) {
  const atlas = new Image();
  const ball = new Image();
  atlas.src = atlasUrl;
  ball.src = ballUrl;
  await Promise.all([atlas.decode(), ball.decode()]);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.scale(2, 2);
  ctx.imageSmoothingEnabled = false;

  // This layer never changes. Tile it once, leaving a tile of scrolling room.
  const background = document.createElement('canvas');
  background.width = 512;
  background.height = 352;
  const bg = background.getContext('2d')!;
  for (let y = 0; y < 352; y += 32) {
    for (let x = 0; x < 512; x += 32) {
      bg.drawImage(atlas, 34, 34, 32, 32, x, y, 32, 32);
    }
  }

  return (data: number[], now: Float32Array, prev: Float32Array, alpha: number, boxes: boolean) => {
    const lerp = (i: number) => prev[i] + (now[i] - prev[i]) * alpha;
    const pixel = (i: number) => Math.round(lerp(i) * 2) / 2;
    const offset = (i: number) => ((pixel(i) % 32) + 32) % 32 - 32;
    ctx.drawImage(background, offset(Frame.bgX), offset(Frame.bgY));

    // Opaque platforms and crates first. Clip large walls to the viewport.
    for (const opaque of [true, false]) {
      for (let i = Input.origin, k = Frame.objects; i < data.length; i += Input.stride, k += Frame.stride) {
        const type = data[i], frame = now[k + 2];
        if ((type < 2) !== opaque || frame < 0) continue;
        const x = pixel(k), y = pixel(k + 1);
        const endX = Math.min(480, x + data[i + 3]);
        const endY = Math.min(320, y + data[i + 4]);
        if (x >= 480 || y >= 320 || endX <= 0 || endY <= 0) continue;
        const [u, v, w, h] = tiles[type];
        const firstX = x + Math.max(0, Math.floor(-x / w)) * w;
        const firstY = y + Math.max(0, Math.floor(-y / h)) * h;
        for (let row = firstY; row < endY; row += h) {
          for (let col = firstX; col < endX; col += w) {
            ctx.drawImage(atlas, u + frame * (w + 1), v, w, h, col, row, w, h);
          }
        }
      }
    }
    ctx.save();
    ctx.translate(240, 160);
    ctx.rotate(lerp(Frame.angle) * Math.PI / 180);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(ball, -16, -16);
    ctx.restore();
    if (now[Frame.boost]) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(now[Frame.boost] * 0.07));
      ctx.drawImage(atlas, 132, 34, 64, 64, 208, 128, 64, 64);
      ctx.globalAlpha = 1;
    }
    if (boxes) {
      ctx.save();
      ctx.lineWidth = 1.5;
      for (let i = Input.origin, k = Frame.objects; i < data.length; i += Input.stride, k += Frame.stride) {
        if (now[k + 2] < 0) continue;
        ctx.strokeStyle = data[i] === 1 ? '#ffb248' : '#a1dfff';
        ctx.strokeRect(pixel(k) + 1, pixel(k + 1) + 1, data[i + 3] - 2, data[i + 4] - 2);
      }
      ctx.strokeStyle = '#7bffb5';
      ctx.strokeRect(224, 144, 32, 32);
      ctx.restore();
    }
  };
}
