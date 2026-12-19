/*
 * desktop.ts
 * Own all Tauri IPC, file dialogs, drag/drop and lifecycle subscriptions. Explicit
 * browser scenarios load development fixtures; release builds exclude them.
 */
import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { listen } from '@tauri-apps/api/event';
import type { ArchiveRequest, Entry, Listing } from '../domain/archive';
import type { Configuration, Operation, Progress, Result } from '../domain/transcription';

const scenario = import.meta.env.DEV ? new URLSearchParams(location.search).get('scenario') : null;
const fixture = scenario
  ? import('./fixtures').then((module) => module.createFixture(scenario))
  : null;
export const simulated = !!fixture;
export const nativeAvailable = !!fixture || isTauri();

// Fail explicitly in an ordinary browser instead of pretending native work succeeded.
function requireNative() {
  if (!nativeAvailable)
    throw new Error('Native desktop services are unavailable. Open the Tauri application.');
}

// Retrieve actual local model status from the integrated engine.
export async function configuration(): Promise<Configuration> {
  if (fixture) return (await fixture).configuration();
  requireNative();
  return invoke('inspect_models');
}

// Return null on picker cancellation; never change selection implicitly.
export async function chooseInput(): Promise<string | null> {
  if (fixture) return (await fixture).chooseInput();
  requireNative();
  return open({
    title: 'Choose MP3 or MP4 file',
    multiple: false,
    filters: [{ name: 'Audio and video', extensions: ['mp3', 'mp4'] }],
  });
}

// Keep progress scoped to one invocation rather than a global event subscription.
export async function perform(
  request: Operation,
  onProgress: (event: Progress) => void,
): Promise<Result> {
  if (fixture) return (await fixture).perform(request, onProgress);
  requireNative();
  const events = new Channel<Progress>();
  events.onmessage = onProgress;
  return invoke('perform', { request, events });
}

// Rust keeps the operation reserved until its worker has actually exited.
export async function cancel(): Promise<void> {
  if (fixture) return (await fixture).cancel();
  return invoke('cancel_operation');
}

export type ExportResult = { saved: string } | { conflict: string };

// Normalize the final suffix before checking for collisions, including manual saves.
export async function saveTranscript(
  target: string,
  text: string,
  policy: 'number' | 'ask' | 'replace',
  manual = false,
): Promise<ExportResult | null> {
  if (fixture) return (await fixture).saveTranscript(target, text, policy, manual);
  const choice = manual
    ? await save({
        title: 'Save transcription',
        defaultPath: target,
        filters: [{ name: 'Text', extensions: ['txt'] }],
      })
    : target;
  if (!choice) return null;
  const path = /\.txt$/i.test(choice) ? choice : choice + '.txt';
  return invoke('save_transcript', { path, text, policy });
}

// Folder opening remains a native action, outside the renderer filesystem boundary.
export async function openModelFolder(): Promise<void> {
  if (fixture) return;
  return invoke('open_model_folder');
}

// Drop callbacks receive real native file paths rather than browser File objects.
export async function watchDrop(onDrop: (path: string) => void): Promise<() => void> {
  if (fixture || !isTauri()) return () => {};
  return getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === 'drop' && event.payload.paths[0]) onDrop(event.payload.paths[0]);
  });
}

// Window-close and application-menu exits share the same renderer decision flow.
export async function watchClose(
  onClose: () => void,
  onError: (message: string) => void,
): Promise<() => void> {
  if (fixture || !isTauri()) return () => {};
  const results = await Promise.allSettled([
    getCurrentWindow().onCloseRequested((event) => {
      event.preventDefault();
      onClose();
    }),
    listen('close-requested', onClose),
    listen<string>('shutdown-error', (event) => onError(event.payload)),
  ]);
  const listeners = results
    .filter((result) => result.status === 'fulfilled')
    .map((result) => result.value);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) {
    listeners.forEach((dispose) => dispose());
    throw failed.reason;
  }
  return () => listeners.forEach((dispose) => dispose());
}

// Close only after native shutdown acknowledges that the worker has been reaped.
export async function close(): Promise<void> {
  if (fixture) return;
  await invoke('shutdown');
  await getCurrentWindow().destroy();
}

// Fixtures persist preferences only within their own browser origin.
export async function preferences(value?: string): Promise<string | null> {
  if (fixture) {
    if (value) localStorage.setItem('test-settings', value);
    return localStorage.getItem('test-settings');
  }
  requireNative();
  return invoke('preferences', { value });
}

// Resolve localized Documents paths through the OS.
export async function documentsFolder(): Promise<string> {
  if (fixture) return '/fixture/Documents/Straggler Transcriber';
  return invoke('documents_folder');
}

// A cancelled folder picker preserves the prior selection.
export async function chooseFolder() {
  if (fixture) return '/fixture/My transcripts';
  return open({ directory: true, title: 'Choose output folder' });
}

// Only act on a path returned by the completed export.
export async function openExport(path: string, reveal: boolean) {
  if (fixture) return;
  await invoke('open_export', { path, reveal });
}

// A clipboard failure never changes the saved state.
export async function copyText(text: string) {
  if (!navigator.clipboard)
    throw new Error('Clipboard unavailable. Select the transcript and copy it manually.');
  await navigator.clipboard.writeText(text);
}

// Open only one of the two fixed project links in the system browser.
export async function projectPage(guide: boolean) {
  if (!fixture) await invoke('project_page', { guide });
}

// Keep native archive paths and persistent records outside the WebView.
export async function archive(request: ArchiveRequest & { action: 'list' }): Promise<Listing>;
export async function archive(request: ArchiveRequest & { action: 'read' }): Promise<Entry>;
export async function archive(
  request: ArchiveRequest & { action: 'create' | 'update' },
): Promise<string>;
export async function archive(request: ArchiveRequest & { action: 'delete' }): Promise<null>;
export async function archive(request: ArchiveRequest): Promise<Listing | Entry | string | null> {
  requireNative();
  if (fixture) return (await fixture).archive(request);
  return invoke('archive', { request });
}
