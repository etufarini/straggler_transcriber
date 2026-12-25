/*
 * transcription.ts
 * Share preset data with the engine and describe the narrow desktop contract.
 */
import languages from '../../../engine/languages.json';
import presets from '../../../engine/presets.json';
export { presets, languages };
export type Preset = keyof typeof presets;
export type Language = keyof typeof languages;
export interface Configuration {
  cacheDir: string;
  models: Record<Preset, boolean>;
  presets: typeof presets;
}
export interface Operation {
  action: 'download' | 'transcribe';
  preset: Preset;
  language: Language;
  input: string | null;
}
export interface DownloadProgress {
  phase: string;
  percent: number | null;
  completedBytes?: number;
  totalBytes?: number | null;
  bytesPerSecond?: number | null;
  secondsLeft?: number | null;
}
export interface Progress extends DownloadProgress {
  version: 1;
  id: number;
  event: 'progress';
}
export interface Result {
  workerExitTimedOut?: boolean;
  text?: string;
  duration?: number;
  replacedAudioMs?: number;
  available?: boolean;
}

// Accept media paths case-insensitively while leaving existence checks to Rust.
export function supportedInput(path: string): boolean {
  return /\.(mp3|mp4)$/i.test(path);
}

// Use either platform's path separator when suggesting the adjacent text export.
export function outputName(input: string): string {
  return input.replace(/\.[^./\\]+$/, '.txt');
}

// Keep user-facing phase text truthful during model loading and media processing.
export function progressLabel(progress: DownloadProgress): string {
  if (progress.phase === 'preparing') return 'Preparing download…';
  if (progress.phase === 'verifying') return 'Verifying model…';
  if (progress.phase === 'downloading') return 'Downloading model…';
  if (progress.phase === 'loading') return 'Loading model and decoding media…';
  if (progress.phase === 'finalizing')
    return 'Transcript received. Waiting for the engine to close…';
  return `Transcribing… ${progress.percent ?? 0}%`;
}
