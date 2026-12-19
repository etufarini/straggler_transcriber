/*
 * site.spec.ts
 * Load Pages directly from a nested path to catch missing or root-relative assets.
 */
import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('the static landing page works offline at phone and desktop widths', async ({ page }) => {
  await page.goto(pathToFileURL(resolve('../site/index.html')).href);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Local transcription.');
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(
      await page.evaluate(() =>
        Array.from(document.images).every((image) => image.naturalWidth > 0),
      ),
    ).toBe(true);
  }
  await page.getByRole('link', { name: 'Run from source' }).click();
  await expect(page.locator('#requirements')).toBeInViewport();
  await expect(page.locator('a[href*="releases/latest"]')).toHaveCount(0);
});
