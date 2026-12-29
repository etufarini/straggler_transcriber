/*
 * transcription.spec.ts
 * Check renderer flows against labelled development fixtures without real files
 * or inference, leaving native IPC and process lifetime to the native smoke test.
 */
import { expect, test, type Page } from '@playwright/test';

// Exercise the real popup and its accessible selected state.
async function pick(page: Page, label: string, option: string) {
  const field = page.getByRole('combobox', { name: label });
  await field.click();
  await page.getByRole('listbox').getByRole('option', { name: option, exact: true }).click();
  await expect(field).toHaveText(option);
}

test('ordinary browser preview cannot start native work', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page).toHaveTitle('Straggler Transcriber');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Straggler Transcriber');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  const appearance = page.getByLabel('Appearance');
  await appearance.selectOption('dark');
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await appearance.selectOption('system');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect
    .poll(() =>
      page.locator('.brand-icon').evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(page.getByText('Interface preview', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start transcription' })).toHaveCount(0);
  await expect(page.getByText('Choose file')).toBeDisabled();
});

test('missing model requires explicit download before transcription and export', async ({
  page,
}) => {
  await page.goto('/?scenario=missing');
  const quality = page.getByLabel('Transcription quality');
  await quality.click();
  await expect(page.getByRole('listbox').getByRole('option')).toHaveText([
    'Standard',
    'High Accuracy',
  ]);
  await expect(page.getByRole('listbox').getByRole('option', { selected: true })).toHaveText(
    'Standard',
  );
  await page.keyboard.press('Escape');
  await expect(quality).toHaveText('Standard');
  await expect(page.getByText('Standard model')).toBeVisible();
  await pick(page, 'Transcription quality', 'High Accuracy');
  await expect(page.getByText('High Accuracy model', { exact: true })).toBeVisible();
  await expect(page.getByText('Missing or incomplete', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Choose file' }).click();
  await expect(page.getByRole('button', { name: 'Start transcription' })).toBeDisabled();
  await page.getByRole('button', { name: 'Download model' }).click();
  await expect(page.getByText('Ready for offline transcription', { exact: true })).toBeVisible();
  await pick(page, 'Transcription quality', 'Standard');
  await expect(page.getByRole('button', { name: 'Start transcription' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Download model' })).toBeEnabled();
  await pick(page, 'Transcription quality', 'High Accuracy');
  await page.getByRole('button', { name: 'Start transcription' }).click();
  await expect(page.getByText('/fixture/example.txt', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Saved automatically · example.txt')).toBeVisible();
  await expect(page.getByText(/damaged audio/)).toHaveCount(0);
  await expect(page.getByLabel('Transcription preview')).toHaveValue(
    'Example local transcription.\nSecond line.',
  );
  await page.getByRole('button', { name: 'Save as…' }).click();
  await expect(page.getByText('/fixture/manual.txt')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Transcription saved');
  expect(await page.evaluate(() => localStorage.getItem('transcriber-fixture-export'))).toContain(
    'Example local transcription.',
  );
});

test('audio loss stays visible after export and clears with the result', async ({ page }) => {
  await page.goto('/?scenario=recovered');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await page.getByRole('button', { name: 'Start transcription' }).click();
  await expect(page.getByText('Saved automatically · example.txt')).toBeVisible();
  const warning = page.getByRole('alert');
  await expect(warning).toContainText('Replaced 21 ms of damaged audio with silence');
  const exported = await page.evaluate(() => localStorage.getItem('transcriber-fixture-export'));
  expect(exported).toContain('Example local transcription.');
  expect(exported).not.toContain('damaged audio');
  await page.getByRole('button', { name: 'New transcription' }).click();
  await expect(warning).toHaveCount(0);
});

test('cancellation releases controls and does not fabricate a result', async ({ page }) => {
  await page.goto('/?scenario=slow');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await page.getByRole('button', { name: 'Start transcription' }).click();
  await expect(page.getByRole('button', { name: 'Choose another file' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Stop' })).toBeEnabled();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Operation cancelled');
  await expect(page.getByRole('button', { name: 'Start transcription' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Save TXT' })).toHaveCount(0);
  await expect(page.getByLabel('Transcription preview')).toHaveCount(0);
});

test('failed export preserves the result and replacement requires a decision', async ({ page }) => {
  await page.goto('/?scenario=save-error');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await page.getByRole('button', { name: 'Start transcription' }).click();
  await expect(page.getByRole('button', { name: 'Save TXT' })).toBeEnabled();
  await expect(page.getByRole('alert')).toContainText('Cannot write the destination file.');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Cannot write the destination file.');
  await page.getByRole('button', { name: 'Save TXT' }).click();
  await expect(page.getByRole('alert')).toContainText('Cannot write the destination file.');
  await expect(page.getByRole('button', { name: 'Save TXT' })).toBeEnabled();
  await page.getByText('Recording options').click();
  await page.getByRole('button', { name: 'Choose another file' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Save TXT' })).toBeEnabled();
});

test('worker errors are explicit and allow another attempt', async ({ page }) => {
  await page.goto('/?scenario=failure');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await page.getByRole('button', { name: 'Start transcription' }).click();
  await expect(page.getByRole('alert')).toContainText('The internal engine exited unexpectedly.');
  await expect(page.getByRole('button', { name: 'Start transcription' })).toBeEnabled();
});

test('settings survive reload and manual export preserves its own result', async ({ page }) => {
  await page.goto('/?scenario=ready');
  await page.getByText('Settings', { exact: true }).click();
  await pick(page, 'Language', 'English');
  await page.getByText('Output', { exact: true }).click();
  await page.getByRole('switch').click();
  await pick(page, 'Save location', 'Custom folder…');
  await pick(page, 'File name', 'Include language');
  await page.getByText('Apply changes').click();
  await expect(page.getByText('Choose file')).toBeVisible();
  await page.reload();
  await page.getByText('Choose file').click();
  await expect(page.getByText('/fixture/My transcripts/example - English.txt')).toBeVisible();
  await page.getByText('Start transcription').click();
  await expect(page.getByRole('status')).toHaveText('Transcription complete');
  await expect(page.getByText('Unsaved transcription')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('transcriber-fixture-export'))).toBeNull();
  await page.keyboard.press('Control+s');
  await expect(page.getByText('/fixture/manual.txt')).toBeVisible();
  await page.getByText('New transcription').click();
  await expect(page.getByLabel('Transcription preview')).toHaveCount(0);
});

test('collisions keep both by default and ask before replacing when configured', async ({
  page,
}) => {
  await page.goto('/?scenario=ready');
  await page.getByText('Choose file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByText('Saved automatically · example.txt')).toBeVisible();
  await page.getByText('Recording options').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByText('Saved automatically · example (2).txt')).toBeVisible();
  await page.getByText('Recording options').click();
  await page.getByText('Change…').click();
  await pick(page, 'If a file already exists', 'Ask before replacing');
  await page.getByText('Apply changes').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByRole('dialog')).toContainText('/fixture/example.txt');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Unsaved transcription')).toBeVisible();
  await page.keyboard.press('Control+s');
  await page.getByText('Replace file').click();
  await expect(page.getByText('Saved · example.txt')).toBeVisible();
});

test('keyboard selection, narrow settings and model actions stay accessible', async ({ page }) => {
  await page.setViewportSize({ width: 680, height: 600 });
  await page.goto('/?scenario=missing');
  const field = page.getByRole('combobox', { name: 'Language' });
  await expect(field).toBeEnabled();
  await expect(field).toHaveText('Auto-detect');
  await field.focus();
  await field.press('i');
  await expect(field).toHaveText('Italian');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(field).toHaveText('Japanese');
  await field.press('e');
  await expect(field).toHaveText('English');
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await expect(settings).toHaveAttribute('title', 'Settings');
  await settings.click();
  await page.getByText('Models', { exact: true }).click();
  await expect(page.getByText('MODEL · cohere-transcribe-2.0-nano')).toBeVisible();
  await expect(page.getByText('MODEL · cohere-transcribe-2.0', { exact: true })).toBeVisible();
  await page.getByText('Download model', { exact: true }).last().click();
  await expect(page.getByText('Available locally')).toBeVisible();
  await page.getByText('Output', { exact: true }).click();
  await pick(page, 'Save location', 'Documents / Straggler Transcriber');
  await expect(page.getByRole('switch')).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(680);
  await page.getByText('Apply changes').click();
  await page.getByText('Choose file').click();
  await expect(
    page.getByText('/fixture/Documents/Straggler Transcriber/example.txt'),
  ).toBeVisible();
});

test('model progress identifies the active preset and clears on cancellation', async ({ page }) => {
  await page.goto('/?scenario=transfer');
  await page.getByText('Settings', { exact: true }).click();
  await page.getByText('Models', { exact: true }).click();
  const models = page.getByRole('region', { name: 'Model availability' });
  await models.last().getByText('Download model').click();
  await expect(models.first().getByRole('progressbar')).toHaveCount(0);
  await expect(models.first().getByText('Download model')).toBeDisabled();
  await expect(models.last().getByRole('progressbar')).toHaveAttribute('value', /^[1-9]/);
  await expect(models.last()).toContainText(' / 100.0 MiB');
  await expect(models.last()).toContainText('1.0 MiB/s');
  await expect(models.last()).toContainText('left');
  await models.last().getByText('Cancel').click();
  await expect(page.getByRole('status')).toHaveText('Operation cancelled');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(models.last().getByText('Download model')).toBeEnabled();
});

test('unknown download size keeps a byte count without a fabricated percentage', async ({
  page,
}) => {
  await page.goto('/?scenario=unknown-size');
  await page.getByText('Download model').click();
  const panel = page.locator('.model-panel');
  await expect(panel).toContainText('MiB/s');
  await expect(panel.getByRole('progressbar')).not.toHaveAttribute('value');
  await expect(panel).not.toContainText('%');
  await expect(panel).not.toContainText('left');
  await panel.getByText('Cancel').click();
  await expect(page.getByRole('status')).toHaveText('Operation cancelled');
});

test('a failed post-download inspection never announces a ready model', async ({ page }) => {
  await page.goto('/?scenario=incomplete');
  await page.getByText('Choose file').click();
  await page.getByText('Download model').click();
  await expect(page.getByRole('alert')).toContainText('missing or incomplete');
  await expect(page.getByRole('status')).toHaveText('Operation failed');
  await expect(page.getByText('Start transcription')).toBeDisabled();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});

test('language selection scrolls at minimum size and retains Auto-detect in history', async ({
  page,
}) => {
  await page.setViewportSize({ width: 680, height: 600 });
  await page.goto('/?scenario=ready');
  await page.getByRole('button', { name: 'Settings' }).click();
  const language = page.getByRole('combobox', { name: 'Language' });
  await expect(language).toHaveText('Auto-detect');
  await language.click();
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(15);
  await language.press('End');
  await expect(
    page.getByRole('listbox').getByRole('option', { name: 'Vietnamese' }),
  ).toBeInViewport({ ratio: 1 });
  await language.press('Home');
  await expect(
    page.getByRole('listbox').getByRole('option', { name: 'Auto-detect' }),
  ).toBeInViewport({ ratio: 1 });
  await language.press('Enter');
  await page.getByText('Storage', { exact: true }).click();
  await page.getByRole('switch').check();
  await page.getByText('Apply changes').click();
  await expect(language).toHaveText('Auto-detect');
  await page.reload();
  await expect(language).toHaveText('Auto-detect');
  await language.click();
  await language.pressSequentially('gr');
  await language.press('Enter');
  await expect(language).toHaveText('Greek');
  await language.click();
  await language.press('Home');
  await language.press('Enter');
  await page.getByText('Choose file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByText('Saved in Transcripts')).toBeVisible();
  await page.getByText('Transcripts', { exact: true }).click();
  await expect(page.getByRole('article')).toContainText('Auto-detect');
});

test('compact progress bars keep space below the track and cancellation in view', async ({
  page,
}) => {
  await page.setViewportSize({ width: 680, height: 600 });
  for (const scenario of ['slow', 'transfer']) {
    await page.goto('/?scenario=' + scenario);
    if (scenario === 'slow') await page.getByText('Choose file').click();
    await page
      .getByText(scenario === 'slow' ? 'Start transcription' : 'Download model', { exact: true })
      .click();
    const bar = page.getByRole('progressbar');
    await expect(bar).toBeInViewport({ ratio: 1 });
    expect(
      await bar.evaluate((element) => innerHeight - element.getBoundingClientRect().bottom),
    ).toBeGreaterThanOrEqual(20);
    const cancel = page.getByRole('button', {
      name: scenario === 'slow' ? 'Stop' : 'Cancel',
      exact: true,
    });
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await cancel.click();
    await expect(page.getByRole('status')).toHaveText('Operation cancelled');
  }
});
