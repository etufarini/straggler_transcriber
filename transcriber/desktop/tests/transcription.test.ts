/*
 * transcription.test.ts
 * Protect platform-neutral input and export naming boundaries.
 */
import { describe, expect, it } from 'vitest';
import { outputName, supportedInput, presets } from '../src/domain/transcription';
describe('media boundaries', () => {
  it('accepts only supported extensions, case-insensitively', () => {
    expect(supportedInput('/recording.MP4')).toBe(true);
    expect(supportedInput('/recording.mp3')).toBe(true);
    expect(supportedInput('/recording.mp3.exe')).toBe(false);
    expect(supportedInput('/folder.mp3/recording')).toBe(false);
  });
  it('suggests adjacent TXT paths without confusing folder extensions', () => {
    expect(outputName('/folder.name/recording.MP3')).toBe('/folder.name/recording.txt');
    expect(outputName('C:\\folder.name\\recording.mp4')).toBe('C:\\folder.name\\recording.txt');
  });
  it('checks the preset mappings shared with the Python worker', () => {
    expect(presets).toEqual({
      Standard: {
        model: 'cohere-transcribe-2.0-nano',
      },
      'High Accuracy': {
        model: 'cohere-transcribe-2.0',
      },
    });
  });
});

import { defaults, destination, readPreferences } from '../src/domain/output';
it('uses local time and never changes the input extension inside folders', () => {
  const now = new Date(2026, 1, 3, 4, 5);
  expect(destination('/folder.mp3/a.b.mp4', { ...defaults, naming: 'date' }, 'it', '', now)).toBe(
    '/folder.mp3/a.b - 2026-02-03 04-05.txt',
  );
  expect(
    destination(
      '/a.mp4',
      { ...defaults, naming: 'suffix', location: 'documents' },
      'en',
      '/Documents/App',
      now,
    ),
  ).toBe('/Documents/App/a - Transcript.txt');
  expect(() =>
    readPreferences(JSON.stringify({ ...defaults, location: 'custom', folder: 'relative' })),
  ).toThrow();
});

it('keeps archive retention off for older preferences and rejects ambiguous consent', () => {
  expect(readPreferences(null).history).toBe(false);
  expect(readPreferences(JSON.stringify({ ...defaults, history: undefined })).history).toBe(false);
  expect(() => readPreferences(JSON.stringify({ ...defaults, history: 'false' }))).toThrow();
});

it('defaults to automatic detection and preserves a saved Italian preference', () => {
  expect(readPreferences(null).language).toBe('auto');
  expect(readPreferences(JSON.stringify({ ...defaults, language: 'it' })).language).toBe('it');
});
