import { expect, test } from '@playwright/test';
import { annotateCode } from '../src/lib/annotations';
import { remarkAnnotatedCode } from '../src/lib/remark-annotated-code.mjs';
import { readSource } from '../src/lib/snippets';

test('all project lists point to the playable Nelinka campaign', async ({ page, request }) => {
  for (const url of ['/', '/about']) {
    await page.goto(url);
    const projects = page.locator('h2:has-text("Projects") + ul');
    await expect(projects.getByRole('link', { name: 'Nelinka', exact: true })).toHaveAttribute('href', '/nelinka');
  }
  expect(await (await request.get('/llms.txt')).text()).toContain('[Nelinka](https://filipkunc.com/nelinka)');
  const game = await request.get('/nelinka');
  expect(game.ok()).toBe(true);
  expect(game.url()).toMatch(/\/nelinka\/index.html$/);
});

test('marks follow the expression and reject ambiguous explanations', () => {
  const example = annotateCode('a\r\n\r\nb = c', [
    ['c', 'read'], ['a', 'read', 'first'], ['b', 'write', 'last'],
  ], 'example');
  expect(example.notes.map(n => [n.line, n.text])).toEqual([[1, 'first'], [3, 'last']]);
  expect(() => annotateCode('abc', [], 'example')).toThrow(/at least one mark/);
  // @ts-expect-error MDX can pass an invalid kind without a type error.
  expect(() => annotateCode('abc', [['b', 'typo', 'value']], 'example')).toThrow(/read, write or error/);
  for (const code of ['missing', 'x + x']) {
    expect(() => annotateCode(code, [['x', 'read', 'value']], 'example')).toThrow(/exactly one.*x/);
  }
  expect(() => annotateCode('foo()', [['foo', 'read'], ['foo()', 'write', 'call']], 'example')).toThrow(/Overlapping/);
  expect(() => annotateCode('a = b', [['a', 'write'], ['b', 'read']], 'example')).toThrow(/one note/);
  expect(() => annotateCode('a = b', [['a', 'write', 'a'], ['b', 'read', 'b']], 'example')).toThrow(/one note/);
});

test('a fenced block inside a note supplies the raw code and language to the listing', () => {
  const code = 'const a = 1\n\nif (a < 2) console.log(a)';
  const listing = {
    type: 'mdxJsxFlowElement', name: 'AnnotatedCode', attributes: [],
    children: [{ type: 'code', lang: 'js', value: code }],
  };
  const note = { type: 'mdxJsxFlowElement', name: 'Note', children: [listing] };
  remarkAnnotatedCode()({ type: 'root', children: [note] }, { fail: (message: string) => { throw new Error(message); } });
  expect(listing.children).toEqual([]);
  expect(listing.attributes).toEqual([
    { type: 'mdxJsxAttribute', name: 'code', value: code },
    { type: 'mdxJsxAttribute', name: 'lang', value: 'js' },
  ]);
});

test('Nelinka keeps short explanations beside the code and gives long lines their own row', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read']);
  await page.goto('/posts/nelinka#project-shadow');
  const shadow = page.locator('#project-shadow');
  const code = readSource('src/content/posts/nelinka/code/lighting.rs').trimEnd();
  await expect(shadow.getByRole('link')).toHaveAttribute('href', /Nelinka\/blob\/.+\/src\/lighting.rs#L82-L86$/);
  await expect(shadow.getByRole('mark')).toHaveCount(4);
  for (const mark of await shadow.getByRole('mark').all()) {
    await expect(mark).toHaveAccessibleDescription(/\S/);
  }
  await shadow.getByRole('button', { name: 'Copy code' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const placement = await shadow.evaluate(figure => {
      const points = figure.querySelectorAll('.point');
      return [...figure.querySelectorAll('.note')].map((note, i) => {
        const row = points[i].getBoundingClientRect();
        return note.getBoundingClientRect().top >= row.bottom ? 'below' : 'beside';
      });
    });
    expect(placement).toEqual([width === 320 ? 'below' : 'beside', 'below', 'below']);
    expect(await shadow.locator('pre').innerText()).toBe(code);
  }
});

test.describe('reading with scripts disabled', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 800 }, colorScheme: 'light' });

  test('the Windows notes keep the annotated file, commands and video together with their summaries', async ({ page }) => {
    await page.goto('/posts/build-on-linux-run-on-windows');
    const notes = page.locator('article > details');
    await expect(notes).toHaveCount(3);
    for (const [i, selector] of ['#windows-mounts', 'pre', 'video'].entries()) {
      const note = notes.nth(i);
      const content = note.locator(selector).first();
      await expect(content).toBeHidden();
      await note.locator('summary').press('Space');
      await expect(content).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }
    await expect(page.locator('#windows-mounts .mark')).toHaveText([
      'windows:/storage', './stage:/shared:Z', './oem:/oem:ro,Z',
    ]);
  });
});
