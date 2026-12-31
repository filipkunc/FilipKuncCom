import { expect, test, type Page } from '@playwright/test';
import { locateRegion, readSource } from '../src/lib/snippets';
import upstream from '../games/ironjump/upstream.json' with { type: 'json' };

const post = '/posts/ironjump-blood';

async function openGame(page: Page) {
  await page.goto(post);
  const game = page.getByRole('group', { name: 'IronJump game' });
  await expect(game.getByRole('button', { name: 'Play' })).toBeEnabled();
  await game.scrollIntoViewIfNeeded();
  const start = new Date('2026-12-31T12:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  return game;
}

test('the Blood experiment reproduces the first contact and the gap at tick 20', async ({ page }) => {
  await page.goto(post);
  const experiment = page.locator('#crates');
  const slider = experiment.getByRole('slider');
  const labels = experiment.locator('svg text');
  await expect(labels).toHaveText(['33.22', '65.22', '32.00', '65.22']);
  await slider.press('Home');
  await expect(labels).toHaveText(['32.00', '64.00', '32.00', '64.00']);
  await experiment.getByRole('button', { name: 'Step' }).click();
  await expect(experiment.locator('.view output')).toHaveText(['0.00 px', '1.22 px']);
  await experiment.getByLabel('Upper crate first').check();
  await expect(experiment.locator('.view output')).toHaveText(['1.22 px', '1.22 px']);
  await experiment.getByLabel('Upper crate first').uncheck();
  await experiment.getByLabel('Start at rest').check();
  await expect(labels).toHaveText(['32.22', '64.22', '32.00', '64.22']);
  await expect(experiment.locator('.view output')).toHaveText(['0.00 px', '0.22 px']);
  await experiment.getByLabel('Start at rest').uncheck();
  await slider.press('End');
  await expect(experiment.locator('.view output')).toHaveText(['0.00 px', '24.40 px']);
  await expect(experiment.getByRole('button', { name: 'Step' })).toBeDisabled();
  await experiment.getByRole('button', { name: 'Replay' }).click();
  await expect(experiment.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(slider).not.toHaveValue('0');
});

test('the level 27 replay reveals a five-tick delay above the normal viewport', async ({ page }) => {
  await page.goto(post);
  const tower = page.locator('#tower');
  const labels = tower.locator('.panel output');
  const difference = tower.locator('.timeline output').last();
  await expect(labels).toHaveText(['60.72 px', '37.62 px']);
  await expect(difference).toHaveText('23.10 px');
  const slider = tower.getByRole('slider');
  await slider.press('Home');
  await expect(labels).toHaveText(['0.00 px', '0.00 px']);
  await slider.fill('64');
  await expect(labels).toHaveText(['0.22 px', '0.00 px']);
  await slider.fill('69');
  await expect(labels).toHaveText(['4.62 px', '0.22 px']);
  await slider.fill('92');
  await expect(labels).toHaveText(['64.00 px', '64.00 px']);
  await expect(difference).toHaveText('0.00 px');
  await tower.getByRole('button', { name: 'Replay' }).click();
  await expect(tower.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(slider).not.toHaveValue('45');
  await slider.fill('86');
  await expect(tower.getByRole('button', { name: 'Replay' })).toBeVisible();
  await expect(difference).toHaveText('23.10 px');
});

test('the property test points readers to the same revision of IronJump on GitHub', async ({ page }) => {
  await page.goto(post);
  const article = page.locator('article');
  await expect(article.locator('a[download], a[href^="data:"], a[href*="/archive/"]')).toHaveCount(0);
  const repo = 'https://github.com/filipkunc/IronJump';
  await article.getByText('How I got the three stacks above').click();
  await expect(article.getByRole('link', { name: 'IronJump/Blood' })).toHaveAttribute(
    'href', repo + '/tree/' + upstream.revision + '/Blood#follow-one-collision',
  );
  await expect(article.getByRole('link', { name: 'src/experiment.blood' })).toHaveAttribute(
    'href', repo + '/blob/' + upstream.revision + '/Blood/src/experiment.blood',
  );
  const line = readSource('games/ironjump/blood/collision.blood').split('\n')
    .findIndex(s => s.trim() === 'bodies[i] = next') + 1;
  await expect(article.getByRole('link', { name: 'bodies[i] = next' })).toHaveAttribute(
    'href', repo + '/blob/' + upstream.revision + '/Blood/src/collision.blood#L' + line,
  );
});

test.describe('static article', () => {
  test.use({ javaScriptEnabled: false });

  test('optional notes open and close from the keyboard on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(post);
    const notes = page.locator('article > details');
    await expect(notes).toHaveCount(3);
    for (const note of await notes.all()) {
      const summary = note.locator('summary');
      await expect(summary.getByText('Note', { exact: true })).toBeVisible();
      await expect(note.locator('p').first()).toBeHidden();
      await summary.press('Enter');
      await expect(note.locator('p').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      await summary.press('Space');
      await expect(note.locator('p').first()).toBeHidden();
    }
  });

  test('the screenshots, first tick and compiler examples work without scripts', async ({ page }) => {
    await page.goto(post);
    await expect(page.locator('#ironjump noscript img')).toBeVisible();
    await expect(page.locator('#ironjump .game')).toBeHidden();
    await expect(page.locator('#crates .view output')).toHaveText(['0.00 px', '1.22 px']);
    await expect(page.locator('#crates .controls')).toBeHidden();
    const loop = page.locator('#collision-loop');
    await expect(loop.locator('.note.read:visible code')).toHaveText('j == 0');
    await expect(loop.locator('.mark.error:visible')).toHaveText('&bodies[j]');
    await expect(loop.locator('.note.error:visible')).toContainText('E0502');
    await loop.getByRole('radio', { name: 'Rust', exact: true }).press('ArrowRight');
    await expect(loop.locator('pre:visible')).toContainText('split_at_mut');
    await expect(loop.locator('pre:visible')).not.toContainText('if i == j');
    await loop.getByText('Blood', { exact: true }).click();
    await expect(loop.locator('.mark.error:visible')).toHaveText('bodies[j].rect');
    await expect(loop.locator('.note.error:visible')).toContainText('live_view');
    await loop.getByText('C++', { exact: true }).click();
    await expect(loop.locator('.mark.error:visible')).toHaveCount(0);
    await expect(loop.locator('pre:visible')).toContainText('const auto& other = bodies[j]');
    await page.locator('summary').filter({ hasText: 'push_back' }).click();
    const append = page.locator('#collision-append');
    await expect(append.locator('pre:visible')).toContainText('push_back');
    await append.getByText('Rust', { exact: true }).click();
    await expect(append.locator('pre:visible')).toContainText('iter_mut()');
    await append.getByText('Blood', { exact: true }).click();
    await expect(append.locator('pre:visible')).toContainText('for b in mut bodies');
    const tests = page.locator('#crate-tests');
    await expect(tests.locator('pre:visible')).toContainText('assert gap.abs() < 0.0001');
    await tests.getByText('Unit test', { exact: true }).click();
    await expect(tests.locator('pre:visible')).toContainText('assert bodies[0].rect.y == 65.22');
    const reductions = page.locator('#shrinking li');
    await expect(reductions.locator('code')).toHaveText(['[2, 4]', '[0, 4]', '[0, 0]']);
    await expect(reductions.locator('strong')).toHaveText(['4.22 px gap', '4.22 px gap', '0.22 px gap']);
    expect(await reductions.evaluateAll(items => items.map(item => item.querySelectorAll('image').length))).toEqual([4, 2, 2]);
  });
});

test('annotated examples copy cleanly and link to matching lines in IronJump', async ({ page }) => {
  await page.goto(post);
  const repo = 'https://github.com/filipkunc/IronJump';
  await expect(page.getByRole('link', { name: 'Blood port', exact: true })).toHaveAttribute(
    'href', repo + '/tree/' + upstream.revision + '/Blood',
  );
  await page.locator('summary').filter({ hasText: 'push_back' }).click();
  const examples: [string, string, keyof typeof upstream.sources, ...string[]][] = [
    ['collision-loop', 'Rust', 'test/borrow.rs', 'alias'],
    ['collision-loop', 'Rust · split', 'test/borrow.rs', 'split'],
    ['collision-loop', 'Blood', 'test/rejected.blood', 'alias'],
    ['collision-loop', 'C++', 'test/borrow.cpp', 'alias'],
    ['collision-append', 'C++', 'test/borrow.cpp', 'append'],
    ['collision-append', 'Rust', 'test/borrow.rs', 'append'],
    ['collision-append', 'Blood', 'test/rejected.blood', 'append'],
    ['collision-fixes', 'Blood', 'blood/collision.blood', 'fall', 'crates'],
    ['collision-fixes', 'Rust · copy', 'test/borrow.rs', 'copy'],
    ['collision-fixes', 'Snapshot', 'blood/experiment.blood', 'snapshot'],
    ['crate-tests', 'Property test', 'blood/experiment.blood', 'property'],
    ['crate-tests', 'Unit test', 'blood/experiment.blood', 'regression'],
  ];
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [id, label, file, ...regions] of examples) {
      const group = page.locator('#' + id);
      await group.getByText(label, { exact: true }).click();
      const listing = group.locator('.listing:visible');
      const source = readSource('games/ironjump/' + file);
      const parts = regions.map(region => locateRegion(source, region));
      const expected = parts.map(p => p.code).join('\n\n');
      const link = repo + '/blob/' + upstream.revision + '/Blood/' + upstream.sources[file]
        + '#L' + parts[0].startLine + '-L' + parts.at(-1)!.endLine;
      await expect(listing.locator('.code-file-label a')).toHaveAttribute('href', link);
      // The site's Copy button uses innerText, including whitespace.
      expect(await listing.locator('pre').innerText()).toBe(expected);
      const placement = await listing.evaluate(panel => {
        const points = [...panel.querySelectorAll('.point')];
        return [...panel.querySelectorAll('.note')].map((note, i) => {
          const text = document.createRange();
          text.selectNodeContents(points[i]);
          const code = text.getBoundingClientRect();
          const box = note.getBoundingClientRect();
          if (box.right > panel.getBoundingClientRect().right + 1) return 'overflow';
          if (box.top >= code.bottom) return 'below';
          return box.left >= code.right ? 'beside' : 'overlap';
        });
      });
      expect(placement.length).toBeGreaterThanOrEqual(2);
      expect(new Set(placement), label).toEqual(new Set([width === 320 ? 'below' : 'beside']));
    }
  }
});

test('the canvas runs the campaign at a fixed rate and respects pause and restart', async ({ page }) => {
  const game = await openGame(page);
  const level = game.getByRole('combobox');
  const canvas = game.locator('canvas');
  const ticks = game.locator('output');
  await expect(level.locator('option')).toHaveCount(30);
  await expect(level).toHaveValue('puzzle');
  const pixels = () => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  const initial = await pixels();
  await game.getByLabel('Collision boxes').check();
  expect(await pixels()).not.toBe(initial);
  await game.getByLabel('Collision boxes').uncheck();
  await game.getByLabel('¼ speed').check();
  await game.getByRole('button', { name: 'Play' }).click();
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(1040);
  await expect(ticks).toHaveText('15');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Escape');
  await page.clock.runFor(1000);
  await expect(ticks).toHaveText('15');
  expect(await pixels()).not.toBe(initial);
  await game.getByRole('button', { name: 'Restart level' }).click();
  await expect(ticks).toHaveText('0');
  expect(await pixels()).toBe(initial);

  await game.getByLabel('¼ speed').uncheck();
  await level.selectOption('exit');
  await game.getByRole('button', { name: 'Play' }).click();
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('Space');
  await page.clock.runFor(1150);
  await expect(game.getByText('Level complete')).toBeVisible();
  await page.clock.runFor(500);
  await expect(level).toHaveValue('platformslearn');
  await page.keyboard.up('Space');
  await page.keyboard.up('ArrowRight');
  await page.locator('#crates').scrollIntoViewIfNeeded();
  await expect(game.getByRole('button', { name: 'Play' })).toBeVisible();
});

test.describe('phone controls', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 } });

  test('two fingers can finish a level, cancellation releases the controls', async ({ page }) => {
    const game = await openGame(page);
    const level = game.getByRole('combobox');
    await level.selectOption('exit');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const points = [];
    for (const [id, name] of ['Roll right', 'Jump'].entries()) {
      const box = (await game.getByRole('button', { name }).boundingBox())!;
      points.push({ id, x: box.x + box.width / 2, y: box.y + box.height / 2 });
    }
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
    await expect(game.locator('.held')).toHaveCount(2);
    await page.clock.runFor(1600);
    await expect(level).toHaveValue('platformslearn');
    await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await expect(game.locator('.held')).toHaveCount(0);
    await page.setViewportSize({ width: 800, height: 360 });
    await expect(level).toHaveValue('platformslearn');
    await expect(game.getByLabel('¼ speed')).toBeVisible();
    expect((await game.boundingBox())!.height).toBeLessThanOrEqual(360);
    await page.setViewportSize({ width: 568, height: 320 });
    expect((await game.boundingBox())!.height).toBeLessThanOrEqual(320);
  });
});
