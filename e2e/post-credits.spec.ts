import { expect, test } from '@playwright/test';

test('a post list shows just the icon until the reader hovers over it', async ({ page }) => {
  await page.goto('/');
  const credit = page.locator('.post-list .writing-credit').first();
  const trigger = credit.locator('summary');
  const note = credit.locator('a');
  await expect(note).toBeHidden();
  await trigger.hover();
  await expect(note).toBeVisible();
  await expect(note).toHaveText((await trigger.getAttribute('aria-label'))!);

  // Follow the same path a mouse takes from the icon to the middle of the link.
  const box = (await note.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  await expect(note).toBeVisible();
  await note.click();
  await expect(page).toHaveURL(/\/about#writing$/);
  await expect(page.locator('#writing')).toBeVisible();
});

test('a credit at the bottom of the screen opens above its icon', async ({ page }) => {
  await page.goto('/posts');
  const credit = page.locator('.post-list .writing-credit').first();
  const box = (await credit.locator('summary').boundingBox())!;
  await page.setViewportSize({ width: 1280, height: Math.ceil(box.y + box.height + 5) });
  await credit.locator('summary').hover();
  await expect(credit.locator('a')).toBeInViewport({ ratio: 1 });
  await page.mouse.move(0, 0);
  await expect(credit.locator('a')).toBeHidden();
});

test('writing credits can be read and dismissed from the keyboard', async ({ page }) => {
  await page.goto('/posts/llms-hallucinations');
  const credit = page.locator('article .writing-credit');
  const trigger = credit.locator('summary');
  const note = credit.locator('a');
  await expect(trigger).toHaveAccessibleName('Written by Filip Kunc');
  await page.locator('#theme-toggle').focus();
  await page.keyboard.press('Tab');
  await expect(trigger).toBeFocused();
  await expect(note).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(note).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(note).toBeHidden();
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test('a tap reveals the full credit within the screen', async ({ page }) => {
    for (const [slug, label] of [
      ['build-on-linux-run-on-windows', 'Written with Codex'],
      ['nelinka', 'Written with Codex'],
      ['old-stuff', 'Written by Filip Kunc'],
      ['work-life', 'Written by Filip Kunc'],
      ['monkey-patching', 'Written with Claude'],
    ]) {
      await page.goto('/posts/' + slug);
      const credit = page.locator('article .writing-credit');
      const note = credit.locator('a');
      await expect(note).toBeHidden();
      await credit.locator('summary').tap();
      await expect(note).toHaveText(label);
      await expect(note).toBeInViewport({ ratio: 1 });
      await page.locator('article > h1').tap();
      await expect(note).toBeHidden();
    }
  });
});
