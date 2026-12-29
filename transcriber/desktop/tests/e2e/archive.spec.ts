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

test('worker exit timeout keeps the result for manual saving only', async ({ page }) => {
  await page.goto('/?scenario=exit-timeout');
  await enable(page);
  await page.getByText('Choose MP3/MP4 file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByRole('alert')).toContainText('The engine took too long to close');
  await expect(page.getByLabel('Transcription preview')).toHaveValue('Recovered transcription.');
  expect(await page.evaluate(() => localStorage.getItem('transcriber-fixture-export'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('test-archive'))).toBeNull();
  await page.getByRole('button', { name: 'New transcription' }).click();
  await expect(page.getByRole('dialog')).toContainText('Replace the unsaved transcription?');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Saved · manual.txt')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('transcriber-fixture-export'))).toBe(
    'Recovered transcription.',
  );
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

test('archive follows Arabic text direction and segments unspaced Japanese words', async ({
  page,
}) => {
  await page.goto('/?scenario=ready');
  await enable(page);
  await page.getByText('Choose MP3/MP4 file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByText('Saved in Transcripts')).toBeVisible();
  await page.evaluate(() => {
    const [entry] = JSON.parse(localStorage.getItem('test-archive')!);
    const items = [
      ['ar', 'مرحبا بالعالم'],
      ['ja', '今日は晴れです'],
    ].map(([language, text]) => ({
      ...entry,
      id: language,
      metadata: { ...entry.metadata, title: language },
      recording: { ...entry.recording, language, text },
    }));
    localStorage.setItem('test-archive', JSON.stringify(items));
  });
  await page.getByText('Transcripts', { exact: true }).click();
  await page.getByText('ar', { exact: true }).click();
  await expect(page.getByLabel('Saved transcript', { exact: true })).toHaveCSS('direction', 'rtl');
  await page.getByText('← Transcripts', { exact: true }).click();
  await page.getByText('ja', { exact: true }).click();
  await expect(page.getByText(/Japanese · [2-9] words/)).toBeVisible();
});

// Give the archive three distinct IDs so sorting and filtering can change row positions.
async function openSelection(page: Page) {
  await page.setViewportSize({ width: 680, height: 600 });
  await page.goto('/?scenario=ready');
  await page.evaluate(() => {
    const items = ['Meeting A', 'Meeting B', 'Interview'].map((title, index) => ({
      id: String(index),
      createdAt: index,
      updatedAt: index,
      model: 'fixture',
      metadata: { title, description: '', favorite: index === 0, tags: [] },
      recording: {
        sourceName: title + '.mp3',
        language: 'auto',
        text: 'Example text',
        preset: 'Standard',
      },
    }));
    localStorage.setItem('test-archive', JSON.stringify(items));
  });
  await page.getByText('Transcripts', { exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
}

test('bulk deletion requires confirmation and only affects matching selections', async ({
  page,
}) => {
  await openSelection(page);
  const all = page.getByRole('checkbox', { name: /Select all/ });
  await page.getByLabel('Select Interview').press('Space');
  await expect(all).toHaveJSProperty('indeterminate', true);
  await page.getByText('Favorites').click();
  await expect(page.getByText('0 selected')).toBeVisible();
  await page.getByText('Favorites').click();
  await all.check();
  await expect(page.getByText('3 selected')).toBeVisible();
  await page.getByText('Clear selection').click();
  await expect(all).not.toBeChecked();
  await page.getByLabel('Select Interview').check();
  await page.getByRole('searchbox').fill('Meeting');
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByText('0 selected')).toBeVisible();
  await all.check();
  await expect(page.getByText('2 selected')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(680);
  await page.getByText('Delete selected').click();
  await expect(page.getByRole('dialog')).toContainText('2 selected transcripts');
  await page.keyboard.press('Escape');
  await expect(page.getByText('2 selected')).toBeVisible();
  await page.getByText('Delete selected').click();
  await page.getByRole('button', { name: 'Delete 2 transcripts' }).click();
  await expect(page.getByText('Deleted 2 transcripts.')).toBeVisible();
  await page.getByRole('searchbox').clear();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('article', { name: 'Interview' })).toBeVisible();
});

test('partial deletion preserves failed entries for retry', async ({ page }) => {
  await openSelection(page);
  await page.getByLabel('Select Meeting A').check();
  await page.getByLabel('Select Meeting B').check();
  await page.getByRole('combobox', { name: 'Sort by' }).click();
  await page.getByRole('option', { name: 'Title A–Z' }).click();
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'test-archive') {
        Storage.prototype.setItem = write;
        throw new Error('Write denied');
      }
      write.call(this, key, value);
    };
  });
  await page.getByText('Delete selected').click();
  await page.getByRole('button', { name: 'Delete 2 transcripts' }).click();
  await expect(page.getByRole('alert')).toContainText('Write denied');
  await expect(page.getByText('1 selected')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByLabel('Select Interview')).not.toBeChecked();
  await page.getByText('Delete selected').click();
  await page.getByRole('button', { name: 'Delete transcript' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('article', { name: 'Interview' })).toBeVisible();
});

test('history shortcuts preserve the workspace and open the selected record', async ({ page }) => {
  await page.goto('/?scenario=ready');
  const sidebar = page.getByRole('navigation', { name: 'Transcript shortcuts' });
  await expect(sidebar).toHaveCount(0);
  await enable(page);
  await page.getByText('Choose MP3/MP4 file').click();
  await page.getByText('Start transcription').click();
  await expect(page.getByText('Saved in Transcripts')).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Toggle sidebar' });
  await toggle.click();
  await expect(sidebar).toHaveCount(0);
  await toggle.click();
  await sidebar.getByText('Search').click();
  await expect(page.getByRole('searchbox')).toBeFocused();
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await back.click();
  await sidebar.getByText('Favorites').click();
  await expect(page.getByRole('button', { name: 'Favorites' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await back.click();
  await sidebar.locator('button[title]').click();
  await expect(page.getByLabel('Saved transcript', { exact: true })).toHaveValue(/Second line/);
  await back.click();
  await expect(page.getByLabel('Transcription preview')).toHaveValue(/Second line/);
  await page.setViewportSize({ width: 680, height: 600 });
  await sidebar.getByText('New transcript').click();
  await expect(page.getByText('Choose a recording')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(680);
});
