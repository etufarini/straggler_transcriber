/*
 * archive.spec.ts
 * Exercise opt-in retention, browsing and recovery independently of model files.
 */
import { test, expect, type Page } from '@playwright/test';

// Navigate through the same opt-in path as a first-time user.
async function enable(page: Page) {
  await page.getByRole('button', { name: 'Transcripts', exact: true }).click();
  await page.getByText('Open storage settings').click();
  await page.getByRole('switch', { name: 'Keep transcript history' }).check();
  await page.getByText('Apply changes').click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
}

test('archive survives reload, edits, search, export and confirmed deletion', async ({ page }) => {
  await page.setViewportSize({ width: 680, height: 600 });
  await page.goto('/?scenario=ready');
  await expect(page.getByRole('button', { name: 'Settings' })).toHaveCSS('width', '40px');
  await enable(page);
  await page.getByText('Choose MP3/MP4 file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByText('Saved in Transcripts')).toBeVisible();
  await page.getByText('Transcripts', { exact: true }).click();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByText('Rename and edit').click();
  await page.getByLabel('Title', { exact: true }).fill('Intervista');
  await page.getByLabel('Description').fill('Appunti');
  await page.getByLabel('Tags (comma-separated)').fill('Lavoro, Test');
  await page.getByRole('checkbox', { name: 'Favorite' }).check();
  await page.getByText('Save changes').click();
  await expect(page.getByRole('article', { name: 'Intervista' })).toBeVisible();
  await page.reload();
  await page.getByText('Transcripts', { exact: true }).click();
  await page.getByText('Favorites').click();
  const search = page.getByRole('searchbox');
  await search.fill('absent');
  await expect(page.getByText('No matching transcripts.')).toBeVisible();
  await search.fill('lavoro');
  await expect(page.getByText('Appunti')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(680);
  await page.getByText('Intervista').click();
  await expect(page.getByLabel('Saved transcript', { exact: true })).toHaveValue(/Second line/);
  await page.getByRole('button', { name: 'Export TXT' }).click();
  await expect(page.getByText('Saved · /fixture/manual.txt')).toBeVisible();
  await page.getByText('Delete', { exact: true }).click();
  await page.getByText('Cancel').click();
  await page.getByText('Delete', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete transcript' }).click();
  await expect(page.getByRole('article')).toHaveCount(0);
  await search.clear();
  await page.getByText('Favorites').click();
  await expect(page.getByText('No saved transcripts yet.')).toBeVisible();
});

test('TXT failure leaves a browsable transcript and the original preview', async ({ page }) => {
  await page.goto('/?scenario=save-error');
  await enable(page);
  await page.getByText('Choose MP3/MP4 file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByText('Saved in Transcripts')).toBeVisible();
  await page.getByText('Transcripts', { exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByLabel('Transcription preview')).toHaveValue(/Example local/);
});

test('archive failure does not block automatic TXT saving', async ({ page }) => {
  await page.goto('/?scenario=archive-error');
  await enable(page);
  await page.getByText('Choose MP3/MP4 file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByRole('alert')).toContainText('Archive unavailable');
  await expect(page.getByText('Saved automatically · example.txt')).toBeVisible();
  await expect(page.getByLabel('Transcription preview')).toHaveValue(/Example local/);
});

test('deleting the only stored copy restores the unsaved preview guard', async ({ page }) => {
  await page.goto('/?scenario=ready');
  await enable(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByText('Output', { exact: true }).click();
  await page.getByRole('switch').uncheck();
  await page.getByText('Apply changes').click();
  await page.getByText('Choose MP3/MP4 file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByText('Saved in Transcripts')).toBeVisible();
  await page.getByText('Transcripts', { exact: true }).click();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByText('Delete', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete transcript' }).click();
  await expect(page.getByText('No saved transcripts yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByText('New transcription').click();
  await expect(page.getByRole('dialog')).toContainText('Replace the unsaved transcription?');
});
