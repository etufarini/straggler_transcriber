/*
 * output.ts
 * Keep output choices independent from the current recording and result.
 */
import { outputName, presets, type Language, type Preset } from './transcription';
export const locations = {
  adjacent: 'Same folder as the recording',
  documents: 'Documents / Straggler Transcriber',
  custom: 'Custom folder…',
};
export const names = {
  plain: 'Same as the recording',
  suffix: 'Include transcription suffix',
  language: 'Include language',
  date: 'Include date and time',
};
export const collisions = { number: 'Keep both files', ask: 'Ask before replacing' };
export const languages = { it: 'Italian', en: 'English' };
export const qualities = Object.fromEntries(
  Object.keys(presets).map((name) => [name, name]),
) as Record<Preset, string>;
export interface Preferences {
  preset: Preset;
  language: Language;
  history: boolean;
  automatic: boolean;
  location: keyof typeof locations;
  folder: string;
  naming: keyof typeof names;
  collision: keyof typeof collisions;
}
export const defaults: Preferences = {
  preset: 'Standard',
  language: 'it',
  history: false,
  automatic: true,
  location: 'adjacent',
  folder: '',
  naming: 'plain',
  collision: 'number',
};

// Reject damaged settings instead of redirecting an automatic export elsewhere.
export function readPreferences(raw: string | null): Preferences {
  if (!raw) return defaults;
  const p = JSON.parse(raw);
  if (
    !p ||
    !Object.hasOwn(presets, p.preset) ||
    !Object.hasOwn(languages, p.language) ||
    (p.history !== undefined && typeof p.history !== 'boolean') ||
    typeof p.automatic !== 'boolean' ||
    !Object.hasOwn(names, p.naming) ||
    !Object.hasOwn(locations, p.location) ||
    !Object.hasOwn(collisions, p.collision) ||
    typeof p.folder !== 'string' ||
    (p.location === 'custom' && !p.folder.startsWith('/'))
  )
    throw new Error('Invalid settings. Review Output before enabling automatic saving.');
  return { ...p, history: p.history ?? false };
}

// Use the local start time and language, even if a save is retried much later.
export function destination(
  input: string,
  p: Preferences,
  language: Language,
  documents: string,
  date: Date,
) {
  // Pad local date components for sortable filenames.
  const two = (v: number) => String(v).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}-${two(date.getMinutes())}`;
  const suffix = { plain: '', language: languages[language], suffix: 'Transcript', date: stamp }[
    p.naming
  ];
  const adjacent = outputName(input);
  const folder =
    p.location === 'adjacent'
      ? adjacent.slice(0, adjacent.lastIndexOf('/'))
      : p.location === 'custom'
        ? p.folder
        : documents;
  const name = adjacent.slice(adjacent.lastIndexOf('/') + 1, -4);
  return folder.replace(/\/$/, '') + '/' + name + (suffix ? ' - ' + suffix : '') + '.txt';
}
