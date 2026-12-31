import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readText } from '../scripts/gw-basic/screen.mjs';

const post = '/posts/gw-basic';
const directory = 'src/content/posts/gw-basic/';
const source = readFileSync(directory + 'jump.bas', 'utf8').trim().replaceAll('\r\n', '\n');
const { font } = JSON.parse(readFileSync(directory + 'vendor/286.json', 'utf8')) as { font: number[] };

const screen = (page: Page) => page.frameLocator('#type-in iframe:visible');

function readScreen(page: Page) {
  return screen(page).locator('canvas').evaluate(readText, { font });
}

// Sample SCREEN 1 pixels at their doubled canvas coordinates. Red and green
// distinguish all four inks, independently of the outer LCD filter.
async function waitForInk(page: Page, ink: number, x: number, y: number, width = 1, height = 1) {
  await expect.poll(() => screen(page).locator('canvas').evaluate((canvas: HTMLCanvasElement, area) => {
    const { ink, x, y, width, height } = area;
    const pixels = canvas.getContext('2d')!.getImageData(x * 2, y * 2, width * 2, height * 2).data;
    for (let i = 0; i < pixels.length; i += 8) {
      if (2 * Number(pixels[i] > 0) + Number(pixels[i + 1] > 0) === ink) return true;
    }
    return false;
  }, { ink, x, y, width, height }), {
    intervals: [20], timeout: 10_000, message: `CGA color ${ink} near (${x},${y})`,
  }).toBe(true);
}

async function type(page: Page, line: string) {
  // Give the emulated keyboard time to release the keys between strokes.
  await page.keyboard.type(line, { delay: 65 });
  await page.keyboard.press('Enter', { delay: 90 });
}

test('pictures fit the article and the tabs, 286 and guide stack on desktop and phone', async ({ page }) => {
  await page.goto(post + '#type-in');
  const pictures = page.locator('article .memory img');
  await expect(pictures).toHaveCount(2);
  await expect(page.locator('#type-in .demo')).toBeEnabled();
  const desk = page.locator('#type-in');
  for (const [width, height] of [[1440, 960], [1280, 720], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await desk.evaluate(el => el.scrollIntoView({ block: 'start' }));
    const column = (await page.locator('article > h1').boundingBox())!;
    for (const image of await pictures.all()) {
      const box = (await image.boundingBox())!;
      expect(box.x).toBeCloseTo(column.x, 0);
      expect(box.width).toBeCloseTo(column.width, 0);
    }
    const tabs = (await desk.locator('.views').boundingBox())!;
    const pc = (await desk.locator('.machine').boundingBox())!;
    const guide = (await desk.locator('.guide').boundingBox())!;
    expect(tabs.y + tabs.height).toBeLessThan(pc.y);
    expect(pc.y + pc.height).toBeLessThan(guide.y);
    expect(pc.x + pc.width / 2).toBeCloseTo(column.x + column.width / 2, 0);
    expect(pc.width).toBeLessThanOrEqual(column.width);
    await expect(desk.locator('.display')).toBeInViewport({ ratio: 1 });
    await expect(desk.locator('section:visible .type-run')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  for (const image of await pictures.all()) {
    await image.click();
    const zoom = page.locator('.lightbox img');
    await expect(zoom).toBeVisible();
    await expect.poll(() => zoom.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(1000);
    await page.keyboard.press('Escape');
    await expect(zoom).toBeHidden();
  }
});

test('the 286 label and keyboard hints fit even on a narrow phone', async ({ page }) => {
  await page.goto(post);
  const desk = page.locator('#type-in');
  await expect(desk.locator('.brand')).toContainText('6 MHz');
  const emulator = desk.locator('.brand').getByRole('link', { name: /PCjs/ });
  await expect(emulator).toHaveAttribute('href', 'https://www.pcjs.org/');
  await expect(emulator).toHaveAttribute('target', '_blank');
  await expect(desk.locator('.steps kbd')).toHaveText(['Enter', 'Space', 'Space']);
  await expect(desk.locator('[data-about=LASER] kbd')).toHaveText(['←', '→', 'Space']);
  const hints = page.locator('#floppy .info').first();
  await expect(hints.locator('kbd')).toHaveText(['←', '↑', '↓', '→', 'Space', 'Enter']);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const link = (await emulator.boundingBox())!;
    expect(link.x + link.width).toBeLessThan((await desk.locator('.modes').boundingBox())!.x);
    const keys = await hints.locator('kbd:has(svg)').evaluateAll(caps => caps.map(cap => {
      const box = cap.getBoundingClientRect();
      const icon = cap.querySelector('svg')!.getBoundingClientRect();
      return {
        top: box.top, width: box.width, height: box.height,
        dx: icon.x + icon.width / 2 - box.x - box.width / 2,
        dy: icon.y + icon.height / 2 - box.y - box.height / 2,
      };
    }));
    expect(keys).toHaveLength(4);
    for (const key of keys) {
      expect(key.top).toBe(keys[0].top);
      expect(key.width).toBe(keys[0].width);
      expect(key.height).toBe(keys[0].height);
      expect(key.dx).toBeCloseTo(0, 0);
      expect(key.dy).toBeCloseTo(0, 0);
    }
  }
});

test('highlights BASIC without changing typed, copied or downloaded code', async ({ page }) => {
  await page.goto(post);
  const listing = page.locator('#type-in .listing');
  await listing.locator('summary').click();
  const code = listing.locator('pre code');
  expect(await code.innerText()).toBe(source);
  await expect(code.locator('.command', { hasText: 'INKEY$' })).toHaveCount(1);
  await expect(code.locator('.value', { hasText: '&H3DA' })).toHaveCount(1);
  await expect(code.locator('.string')).toHaveText(['"OUCH!"', '" "', '"MADE IT!"']);
  const colors = await code.evaluate(el =>
    ['.label', '.command', '.value', '.string'].map(selector => getComputedStyle(el.querySelector(selector)!).color));
  expect(new Set(colors).size).toBe(4);
  expect(await page.locator('#type-in [data-line]').evaluateAll(lines =>
    lines.every(line => line.querySelector('code')!.textContent === line.getAttribute('data-line')))).toBe(true);

  const sheet = page.locator('#graph-paper');
  await sheet.getByRole('button', { name: 'Row 1, column 6, 0' }).click();
  await sheet.getByRole('button', { name: '3 — Gray' }).click();
  await sheet.getByRole('button', { name: 'Row 2, column 6, 0' }).click();
  await sheet.locator('summary').click();
  await expect(sheet.locator('pre .inks').first()).toHaveText('0,0,0,2,0,2,0,0');
  await expect(sheet.locator('pre .inks').nth(1)).toHaveText('0,0,0,3,0,3,0,0');
  const floppy = page.locator('#floppy details');
  for (const section of await floppy.all()) await section.locator('summary').click();
  for (const name of ['PAPER', 'DRAW', 'MAKE', 'CLIMB', 'LASER']) {
    const section = name === 'PAPER' ? sheet : floppy.filter({ has: page.locator(`[download="${name}.BAS"]`) }).last();
    const href = await section.locator(`[download="${name}.BAS"]`).getAttribute('href');
    const plain = decodeURIComponent(href!.split(',')[1]).replaceAll('\r\n', '\n').trimEnd();
    expect(await section.locator('pre').innerText()).toBe(plain);
  }
});

test('the six lessons build a complete playable program at an empty prompt', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(post);
  await expect(page.locator('#type-in .demo')).toBeEnabled();
  await expect(page.locator('body')).toBeFocused();
  await screen(page).locator('textarea').click();
  await type(page, 'LIST');
  await expect.poll(() => readScreen(page)).toContain('LIST\nOk');

  for (let i = 0; i < 6; i++) {
    if (i) await page.locator('#type-in .next').click();
    const lines = page.locator('#type-in section:visible .type-lines code');
    for (const line of await lines.allTextContents()) {
      if (line !== 'RUN') await type(page, line);
    }
  }

  await type(page, 'LIST');
  await expect.poll(() => readScreen(page)).toContain(source + '\nOk');
  await type(page, 'RUN');
  await expect.poll(() => readScreen(page), { timeout: 10_000 }).toContain('OUCH!\nOk');
  await type(page, 'RUN');
  // Wait for the sprite to approach the brick, independently of host speed.
  await waitForInk(page, 3, 150, 140, 4, 8);
  await page.keyboard.press('Space');
  await expect.poll(() => readScreen(page), { timeout: 10_000 }).toContain('MADE IT!\nOk');
  await page.keyboard.press('Tab');
  await expect(page.locator('#type-in [data-key=RUN]')).toBeFocused();
});

test('the demo runs the same game and preserves an unfinished line', async ({ page }) => {
  await page.goto(post);
  await screen(page).locator('textarea').click();
  await page.keyboard.type('10 PRINT ', { delay: 85 });
  await expect.poll(() => readScreen(page)).toContain('10 PRINT');
  const demo = page.locator('#type-in .demo');
  await demo.click();
  await expect.poll(() => readScreen(page), { timeout: 12_000 }).toContain('OUCH!\nOk');
  await page.locator('#type-in [data-key=LIST]').click();
  await expect.poll(() => readScreen(page)).toContain(source + '\nOk');
  await page.locator('#type-in [data-about=JUMP] .swap').click();
  const run = page.locator('#type-in [data-key=RUN]');
  await run.click();
  // RUN queues behind the new line 50. Wait for typing and the walk separately.
  await expect(run).not.toHaveAttribute('aria-busy', 'true', { timeout: 10_000 });
  await expect.poll(() => readScreen(page), { timeout: 10_000 }).toContain('OUCH!\nOk');
  // The robot has a magenta antenna where the smiley had white pixels.
  await waitForInk(page, 2, 165, 140);
  await page.getByRole('button', { name: 'Type it in', exact: true }).click();
  await type(page, '"HELLO"');
  await type(page, 'RUN');
  await expect.poll(() => readScreen(page)).toContain('\nHELLO\nOk');
});

test('the two PUT lines match the game and deleting the second leaves a trail', async ({ page }) => {
  await page.goto(post);
  const pair = page.locator('pre.basic-listing:visible', { hasText: '100 PUT' });
  const lines = source.split('\n').filter(line => /^(100|140) /.test(line));
  await expect(pair.locator('.statement')).toHaveText(lines);
  await expect(page.locator('#type-in .demo')).toBeEnabled();
  await page.getByRole('link', { name: 'Run a copy of the game' }).click();
  await expect.poll(() => readScreen(page), { timeout: 12_000 }).toContain('OUCH!\nOk');
  await type(page, '140');
  await type(page, 'RUN');
  await waitForInk(page, 3, 80, 140, 8, 8);
  await expect.poll(() => readScreen(page), { timeout: 10_000 }).toContain('OUCH!\nOk');
  // The leftmost two columns of the first face are still there at the brick.
  await waitForInk(page, 3, 0, 140, 2, 8);
  await type(page, lines[1]);
  await type(page, 'LIST 140');
  await expect.poll(() => readScreen(page)).toContain(lines[1] + '\nOk');
});

test('a direct link loads the shooter and a well-timed shot hits the bug', async ({ page }) => {
  await page.goto(post + '?play=laser#type-in');
  await expect(page.locator('#type-in [data-about=LASER]')).toBeVisible();
  await waitForInk(page, 3, 159, 176, 2);
  await page.keyboard.press('ArrowRight');
  await waitForInk(page, 3, 169, 176, 2);
  await waitForInk(page, 2, 170, 25, 1, 35);
  await page.keyboard.press('Space');
  await expect.poll(() => readScreen(page)).toContain('HIT!\nOk');
});

test('held keyboard and on-screen arrows steer the jet and release cleanly', async ({ page }) => {
  await page.goto(post + '?play=laser#type-in');
  await waitForInk(page, 3, 159, 176, 2);
  const left = page.getByRole('button', { name: 'Left arrow' });
  const right = page.getByRole('button', { name: 'Right arrow' });
  await page.keyboard.down('ArrowLeft');
  await expect(left).toHaveAttribute('data-held', '');
  await waitForInk(page, 3, 85, 176, 24);
  await page.keyboard.up('ArrowLeft');
  await expect(left).not.toHaveAttribute('data-held');
  await right.hover();
  await page.mouse.down();
  await waitForInk(page, 3, 200, 176, 24);
  await page.mouse.up();
  await expect(right).not.toHaveAttribute('data-held');
  // Wait for the bug to cross the lower half. If a repeat stuck, the
  // jet would have moved all the way to the right by then.
  await waitForInk(page, 2, 0, 112, 320, 16);
  await waitForInk(page, 3, 199, 176, 44);
});

test('edit and replay on the 286 without losing the lesson or the drawing', async ({ page }) => {
  await page.goto(post + '#type-in');
  const desk = page.locator('#type-in');
  const view = (name: string) => desk.locator(`[data-view=${name}]`);
  const pad = desk.locator('[data-about=PAPER]');
  const full = page.locator('#graph-paper');
  const apply = pad.locator('.apply');
  await expect(view('type')).toBeEnabled();
  await desk.locator('.next').click();
  await page.keyboard.type('10 PRINT ', { delay: 85 });
  await expect.poll(() => readScreen(page)).toContain('10 PRINT');
  await view('paper').click();
  await expect(view('paper')).toHaveAttribute('aria-pressed', 'true');
  await expect(desk.locator('.directory')).toBeHidden();
  await expect(pad.locator('.rows code:visible')).toHaveCount(8);
  await expect(apply).toBeEnabled();

  // Give him a second antenna, then color its stem during automatic typing.
  await pad.locator('.square').nth(5).click();
  await expect(full.locator('.rows code').first()).toHaveText('210 DATA 0,0,0,2,0,2,0,0');
  await expect(apply).toHaveText('Run drawing');
  await apply.click();
  await expect(apply).toBeDisabled();
  await pad.locator('.square').nth(13).focus();
  await page.keyboard.press('1');
  await expect(full.locator('.rows code').nth(1)).toHaveText('220 DATA 0,0,0,3,0,1,0,0');
  await expect(apply).toHaveText('Run drawing');
  await expect.poll(() => readScreen(page), { timeout: 10_000 }).toContain('OUCH!\nOk');
  await waitForInk(page, 2, 167, 140);
  await apply.click();
  await expect(apply).toHaveText('Run again');
  await expect.poll(() => readScreen(page), { timeout: 10_000 }).toContain('OUCH!\nOk');
  await waitForInk(page, 2, 167, 140);
  await waitForInk(page, 1, 167, 141);
  await pad.locator('[data-line]').click();
  const rows = await full.locator('.rows code').allTextContents();
  await expect.poll(() => readScreen(page)).toContain(rows.join('\n') + '\nOk');
  await view('games').click();
  await expect(desk.locator('[data-play=JUMP]')).toHaveAttribute('aria-pressed', 'true');
  await view('type').click();
  await expect(desk.locator('section:visible h3')).toHaveText('Pick him up');
  await type(page, '"HELLO"');
  await type(page, 'RUN');
  await expect.poll(() => readScreen(page)).toContain('\nHELLO\nOk');
  await view('paper').click();
  await expect(pad.locator('.rows code')).toHaveText(rows);
  await expect(apply).toBeEnabled({ timeout: 12_000 });
  await expect.poll(() => readScreen(page), { timeout: 10_000 }).toContain('OUCH!\nOk');
  await waitForInk(page, 1, 167, 141);
});

test('the 286 can retry a failed load without losing the guide', async ({ page }) => {
  await page.route(/\/286[^/]*\.json$/, route => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto(post);
  const retry = page.getByRole('button', { name: 'Retry' });
  await expect(retry).toBeEnabled();
  await expect(page.locator('#type-in section:visible code').first()).toHaveText('10 SCREEN 1');
  await retry.click();
  await expect(page.locator('#type-in .demo')).toBeEnabled();
  await expect.poll(() => readScreen(page)).toMatch(/^Ok\n/);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 } });

  test('notes and listings open from their labels and fit a narrow screen', async ({ page }) => {
    await page.goto(post);
    const panels = page.locator('#type-in details, #graph-paper details, #floppy details');
    await expect(panels).toHaveCount(9);
    for (const panel of await panels.all()) {
      const summary = panel.locator('summary');
      const listing = panel.locator('pre');
      const hasCode = (await listing.count()) > 0;
      const content = hasCode ? listing : panel.locator('p').first();
      await expect(summary.locator('svg')).toBeVisible();
      await expect(content).toBeHidden();
      await summary.getByText(hasCode ? 'Code' : 'Note', { exact: true }).tap();
      await expect(content).toBeVisible();
      if (hasCode) {
        expect(await listing.evaluate(pre => pre.scrollWidth <= pre.clientWidth)).toBe(true);
      }
      await summary.press('Space');
      await expect(content).toBeHidden();
    }
  });

  test('switching views while either keyboard is typing preserves both programs', async ({ page }) => {
    await page.goto(post + '#type-in');
    const desk = page.locator('#type-in');
    const view = (name: string) => desk.locator(`[data-view=${name}]`).tap();
    const step = desk.locator('section:visible .type-run');
    await step.tap();
    await expect(step).toHaveText('Stop · 3/4');
    await view('paper');
    const apply = desk.locator('.apply');
    await expect(apply).toBeEnabled();
    await desk.locator('.square').nth(5).tap();
    await apply.tap();
    await expect(apply).toHaveText('Typing…');
    await view('type');
    await expect.poll(() => readScreen(page)).toMatch(/^☺\nOk/);
    await view('paper');
    await expect.poll(() => readScreen(page), { timeout: 12_000 }).toContain('OUCH!\nOk');
    await waitForInk(page, 2, 167, 140);
    await view('type');
    await desk.locator('[data-key=LIST]').tap();
    await expect.poll(() => readScreen(page)).toContain('10 SCREEN 1\n20 CLS\n30 PRINT CHR$(1)\nOk');
  });

  test('Type & run enters just the current step, including RUN, with one tap', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(post + '#type-in');
    const desk = page.locator('#type-in');
    const start = desk.locator('section:visible .type-run');
    const next = desk.locator('.next');
    await expect(start).toBeEnabled();
    await expect(start).toBeInViewport({ ratio: 1 });
    await start.tap();
    await expect(start).toHaveText('Stop · 2/4');
    await expect(desk.locator('.send[aria-busy]')).toHaveAttribute('data-line', '20 CLS');
    await start.tap();
    await expect(start).toHaveText('Type & run');
    await desk.locator('[data-key=LIST]').tap();
    await expect.poll(() => readScreen(page)).toContain('LIST\n10 SCREEN 1\nOk');

    for (let i = 0; i < 6; i++) {
      if (i) await next.tap();
      await expect(start).toBeInViewport({ ratio: 1 });
      await start.tap();
      await expect(next).toBeDisabled();
      await expect(start).toHaveText('Type & run', { timeout: 20_000 });
      await expect(next).toBeEnabled();
      if (i === 0) await expect.poll(() => readScreen(page)).toMatch(/^☺\nOk/);
      if (i === 1) await waitForInk(page, 3, 0, 140, 8, 8);
      if (i === 2) await waitForInk(page, 3, 300, 140, 8, 8);
      // Start the next step while the previous version is still walking.
      if (i === 3 || i === 4) await waitForInk(page, 3, 16, 140, 32, 8);
    }
    await expect.poll(() => readScreen(page), { timeout: 10_000 }).toContain('OUCH!\nOk');
    await desk.locator('[data-key=LIST]').tap();
    await expect.poll(() => readScreen(page)).toContain(source + '\nOk');
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
  });

  test('a phone in landscape can reach the editor keys while reading the instructions', async ({ page }) => {
    await page.goto(post + '?play=draw#type-in');
    const desk = page.locator('#type-in');
    await expect(desk.locator('[data-about=DRAW]')).toBeVisible();
    // The guide appears before PCjs finishes loading the editor and focusing its screen.
    await waitForInk(page, 3, 80, 20);
    for (const [width, height] of [[568, 320], [667, 375], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await desk.evaluate(el => el.scrollIntoView({ block: 'start' }));
      const label = desk.locator('.machine .label');
      expect(await label.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      // The runner's system font is wider than some local fonts.
      const wide = await label.evaluate(el => {
        el.style.fontFamily = 'monospace';
        const fits = el.scrollWidth <= el.clientWidth;
        el.style.removeProperty('font-family');
        return fits;
      });
      expect(wide).toBe(true);
      await expect(desk.locator('[data-key=Enter]')).toBeInViewport({ ratio: 1 });
      await expect(desk.locator('[data-key=Space]')).toBeInViewport({ ratio: 1 });
      await desk.locator('.directory').scrollIntoViewIfNeeded();
      await expect(desk.locator('.display')).toBeInViewport({ ratio: 1 });
      await expect(desk.locator('[data-key=Space]')).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
    }
  });

  test('graph paper turns each edited row into BASIC and the same eight pixels', async ({ page }) => {
    await page.goto(post + '#graph-paper');
    const sheet = page.locator('#graph-paper');
    const run = sheet.locator('.play-paper');
    await expect(run).toBeEnabled();
    const cells = sheet.locator('.square');
    const original = await sheet.locator('.rows code').allTextContents();
    await sheet.locator('.clear').tap();
    await expect(run).toBeDisabled();
    await sheet.locator('.pencil[data-ink="1"]').tap();
    for (let i = 0; i < 8; i++) await cells.nth(i * 9).tap();
    const rows = await sheet.locator('.rows code').allTextContents();
    expect(rows).toEqual(Array.from({ length: 8 }, (_, y) =>
      `${210 + 10 * y} DATA ${Array.from({ length: 8 }, (_, x) => Number(x === y)).join(',')}`
    ));
    const url = await sheet.locator('a[download]').getAttribute('href');
    const file = decodeURIComponent(url!.split(',')[1]).trim().split('\r\n');
    expect(file).toHaveLength(35);
    expect(file.slice(-8)).toEqual(rows);
    expect(file).toContain('32 READ INK');
    expect(file).toContain('33 PSET (COL,ROW),INK');
    expect(file.join('\n')).not.toContain('BLOAD');
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);

    await run.tap();
    const about = page.locator('#type-in [data-about=PAPER]');
    await expect(about).toBeVisible();
    await expect(about.locator('.rows code:visible')).toHaveCount(1);
    await expect(about.locator('.apply')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#type-in [data-key=Space]')).toBeInViewport({ ratio: 1 });
    // Let the 286 type all eight lines and run into the brick.
    await expect.poll(() => readScreen(page), { timeout: 35_000 }).toContain('OUCH!\nOk');
    const picture = await screen(page).locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      const pixels = canvas.getContext('2d')!.getImageData(162 * 2, 140 * 2, 16, 16).data;
      return Array.from({ length: 8 }, (_, y) => Array.from({ length: 8 }, (_, x) => {
        const i = 4 * (y * 32 + x * 2);
        return 2 * Number(pixels[i] > 0) + Number(pixels[i + 1] > 0);
      }).join(','));
    });
    expect(picture).toEqual(rows.map(row => row.slice(9)));
    await about.locator('[data-line]').tap();
    await expect.poll(() => readScreen(page)).toContain(rows.join('\n') + '\nOk');
    await about.locator('a').tap();
    await sheet.locator('.reset').tap();
    expect(await sheet.locator('.rows code').allTextContents()).toEqual(original);
  });

  test('draw, save, climb all four platforms and recover the same robot', async ({ page }) => {
    await page.goto(post);
    await expect(page.locator('#type-in .demo')).toBeEnabled();
    await page.locator('#floppy [data-play=DRAW]').tap();
    const tap = (key: string) => page.locator(`#type-in [data-key="${key}"]`).tap();
    await expect(page.locator('#type-in [data-about=DRAW]')).toBeVisible();
    await waitForInk(page, 3, 80, 20); // Cursor on the antenna.
    await waitForInk(page, 0, 84, 24); // Contrasting inner frame.
    await waitForInk(page, 2, 89, 29); // Original color at the center.
    await waitForInk(page, 3, 89, 12); // Column and row marks.
    await waitForInk(page, 3, 12, 29);
    await tap('Space');
    await waitForInk(page, 3, 243, 72);
    await tap('ArrowRight');
    await tap('ArrowDown');
    await waitForInk(page, 3, 100, 40);
    await waitForInk(page, 0, 89, 12);
    await waitForInk(page, 0, 12, 29);
    await waitForInk(page, 3, 109, 12);
    await waitForInk(page, 3, 12, 49);
    await tap('Space');
    await waitForInk(page, 1, 244, 73);
    await tap('Enter');
    await expect(page.locator('#type-in [data-about=CLIMB]')).toBeVisible();
    await expect.poll(() => readScreen(page)).toContain('HOME');
    // Follow the robot's head across each platform, reversing direction twice.
    await waitForInk(page, 3, 63, 169, 16);
    await tap('Space');
    await waitForInk(page, 3, 128, 137, 16);
    await tap('Space');
    await waitForInk(page, 3, 196, 105, 16);
    await tap('ArrowLeft');
    await waitForInk(page, 3, 150, 105, 14);
    await tap('Space');
    await waitForInk(page, 3, 84, 73, 14);
    await tap('ArrowRight');
    await waitForInk(page, 3, 132, 73, 12);
    await tap('Space');
    await expect.poll(() => readScreen(page)).toContain('MADE IT!\nOk');

    const download = page.waitForEvent('download');
    await page.locator('#type-in .download-bot').tap();
    const file = await download;
    expect(file.suggestedFilename()).toBe('BOT.PIC');
    const original = readFileSync(directory + 'bot.pic');
    original[11] = 3;     // First group of four pixels in row 0.
    original[14] = 0x40;  // Second group of four pixels in row 1.
    expect(readFileSync(await file.path()).subarray(7, 27)).toEqual(original.subarray(7, 27));
    await page.locator('#type-in [data-view=type]').tap();
    await expect(page.locator('#type-in .steps')).toBeVisible();
    await page.locator('#type-in .demo').tap();
    await page.locator('#type-in [data-play=DRAW]').tap();
    await waitForInk(page, 3, 80, 20);
    await waitForInk(page, 3, 243, 72);
    await waitForInk(page, 1, 244, 73);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
  });

  test('tapping lines queues them in order and can replace a typo', async ({ page }) => {
    await page.goto(post);
    const first = page.locator('#type-in section:visible .type-lines .send');
    await expect(first.first()).toBeEnabled();
    const machine = page.locator('#type-in .machine');
    await expect(machine.locator('[data-mode]')).toHaveText(['LCD', 'CGA']);
    await expect(machine).toHaveAttribute('data-display', 'lcd');
    const display = machine.locator('.display');
    const box = (await display.boundingBox())!;
    await machine.locator('[data-mode=cga]').tap();
    await expect(machine).toHaveAttribute('data-display', 'cga');
    await expect(display).toHaveCSS('filter', 'none');
    expect((await display.boundingBox())!.height).toBe(box.height);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
    await machine.locator('[data-mode=lcd]').tap();
    await expect(display).not.toHaveCSS('filter', 'none');
    for (const line of await first.all()) await line.tap();
    await expect.poll(() => readScreen(page), { timeout: 10_000 }).toMatch(/^☺\nOk/);
    await page.locator('#type-in .snake summary').tap();
    await page.locator('#type-in .snake .send').tap();
    await expect.poll(() => readScreen(page)).toContain('XXXXX☺    O');
    await screen(page).locator('textarea').tap();
    await type(page, '30 POSD CHR$(1)');
    await type(page, 'RUN');
    await expect.poll(() => readScreen(page)).toContain('Syntax error in 30');
    await first.nth(2).tap();
    await first.last().tap();
    await expect.poll(() => readScreen(page)).toMatch(/^☺\nOk/);
    await page.locator('#type-in .next').tap();
    await expect(page.locator('#type-in section:visible h3')).toHaveText('Pick him up');
  });
});

test('the lessons and DOS text file also work without scripts', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.goto(post);
  await expect(page.locator('#type-in section:visible')).toHaveCount(9);
  await expect(page.locator('#type-in .type-run:visible')).toHaveCount(0);
  await expect(page.locator('#type-in noscript img')).toHaveJSProperty('naturalWidth', 1030);
  await page.locator('#type-in .listing summary').click();
  const url = await page.locator('#type-in [download="JUMP.BAS"]').getAttribute('href');
  expect(decodeURIComponent(url!.split(',')[1])).toBe(source.replaceAll('\n', '\r\n') + '\r\n');
  for (const name of ['BOT', 'JET', 'BUG']) {
    const link = page.locator(`#floppy [download="${name}.PIC"]`).first();
    const href = await link.getAttribute('href');
    const bytes = href!.startsWith('data:') ? Buffer.from(href!.split(',')[1], 'base64')
      : await (await page.request.get(new URL(href!, page.url()).href)).body();
    expect(bytes).toEqual(readFileSync(directory + name.toLowerCase() + '.pic'));
  }
  await page.close();
});
