// Run inside the browser with locator.evaluate(). The emulator has no text DOM.
// Match the ROM glyphs in the CGA framebuffer, marking non-text graphics with ·.
/** @param {HTMLCanvasElement} canvas @param {{ font: number[], scale?: number }} options */
export function readText(canvas, { font, scale = 2 }) {
  const glyphs = new Map();
  for (let code = 32; code < 127; code++) {
    glyphs.set(font.slice(code * 8, code * 8 + 8).join(), String.fromCharCode(code));
  }
  glyphs.set(font.slice(8, 16).join(), '☺');
  const { width, height } = canvas;
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  const lines = [];
  // An 8×8 character fills 8×16 canvas pixels at boot and 16×16 in SCREEN 1.
  for (let top = 0; top < height; top += 16) {
    let line = '';
    for (let left = 0; left < width; left += 8 * scale) {
      const bitmap = [];
      for (let y = top; y < top + 16; y += 2) {
        let row = 0;
        for (let x = left; x < left + 8 * scale; x += scale) {
          row = (row << 1) | Number(pixels[4 * (y * width + x)] > 0);
        }
        bitmap.push(row);
      }
      line += glyphs.get(bitmap.join()) ?? '·';
    }
    lines.push(line.trimEnd());
  }
  return lines.join('\n');
}
