/*
 * site.spec.ts
 * Load Pages directly from a nested path to catch missing or root-relative assets.
 */
import { expect, test } from '@playwright/test';
import languages from '../../../engine/languages.json' with { type: 'json' };
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('the static landing page works offline at phone and desktop widths', async ({ page }) => {
  await page.goto(pathToFileURL(resolve('../site/index.html')).href);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Local transcription.');
  await expect(page.getByText('Delete several at once')).toBeVisible();
  await page.getByText('Delete several at once').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Your recordings and exported TXT files/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Straggler', exact: true })).toHaveCount(2);
  await page.getByText('All 14 languages', { exact: true }).click();
  for (const [code, name] of Object.entries(languages)) {
    if (code !== 'auto') await expect(page.locator('.language-list')).toContainText(name);
  }
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(
      await page.evaluate(() =>
        Array.from(document.images).every((image) => image.naturalWidth > 0),
      ),
    ).toBe(true);
  }
  await page.getByRole('link', { name: 'Download 1.0.0' }).click();
  await expect(page.locator('#downloads')).toBeInViewport();
  const assets = page.locator('#downloads a[href*="/releases/download/"]');
  await expect(assets).toHaveCount(4);
  for (const suffix of ['macos-arm64.dmg', 'amd64.deb', 'arm64.deb', 'SHA256SUMS']) {
    await expect(page.locator(`#downloads a[href$="${suffix}"]`)).toHaveCount(1);
  }
  await page.getByRole('link', { name: 'Run from source' }).click();
  await expect(page.locator('#requirements')).toBeInViewport();
  await expect(page.locator('a[href*="releases/latest"]')).toHaveCount(0);
});

test('appearance follows the selected theme and falls back to system without scripts', async ({
  page,
  browser,
}) => {
  const url = pathToFileURL(resolve('../site/index.html')).href;
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(url);
  const group = page.getByRole('radiogroup', { name: 'Appearance' });
  const system = group.getByRole('radio', { name: 'System' });
  await expect(system).toBeChecked();
  const image = page.locator('.app-window img');
  for (const mode of ['light', 'dark', 'system']) {
    const choice = group.getByRole('radio', { name: new RegExp(mode, 'i') });
    await choice.click();
    await expect(choice).toBeChecked();
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.currentSrc))
      .toContain(mode === 'light' ? 'desktop-light.png' : 'desktop-dark.png');
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.currentSrc))
    .toContain('desktop-light.png');
  await system.focus();
  await page.keyboard.press('ArrowLeft');
  const dark = group.getByRole('radio', { name: 'Dark' });
  await expect(dark).toBeFocused();
  await expect(dark).toBeChecked();
  await expect(dark.locator('..')).toHaveCSS('outline-style', 'solid');
  await page.reload();
  await expect(dark).toBeChecked();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.currentSrc))
    .toContain('desktop-dark.png');
  const offline = await browser.newPage({ javaScriptEnabled: false, colorScheme: 'dark' });
  await offline.goto(url);
  await expect(offline.getByLabel('Appearance')).toBeHidden();
  await expect(offline.getByRole('link', { name: 'Download 1.0.0' })).toBeVisible();
  await offline.close();
});
