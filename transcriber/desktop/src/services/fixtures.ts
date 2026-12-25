/*
 * fixtures.ts
 * Clearly labelled development scenarios for browser interaction tests. This
 * module is dynamically imported only in development and never used for inference.
 */
import { presets } from '../domain/transcription';
import type { ArchiveRequest, Entry } from '../domain/archive';
import type { Configuration, Operation, Progress, Result } from '../domain/transcription';

// Keep fake state per page so browser checks cannot use personal models or data.
export function createFixture(scenario: string) {
  if (
    ![
      'ready',
      'recovered',
      'missing',
      'failure',
      'exit-timeout',
      'slow',
      'save-error',
      'archive-error',
      'transfer',
      'unknown-size',
      'incomplete',
    ].includes(scenario)
  )
    throw new Error(`Unknown development scenario: ${scenario}`);
  const available = !['missing', 'transfer', 'unknown-size', 'incomplete'].includes(scenario);
  const models = { Standard: available, 'High Accuracy': available };
  const files = new Set<string>();
  let cancelled = false;

  // Simulate only the typed desktop contract, with explicit cancellation boundaries.
  async function perform(request: Operation, progress: (value: Progress) => void): Promise<Result> {
    cancelled = false;
    const downloading = request.action === 'download';
    const steps = ['slow', 'transfer', 'unknown-size'].includes(scenario) ? 100 : 4;
    const known = scenario !== 'unknown-size';
    for (let step = 0; step < steps; step++) {
      await new Promise((resolve) => setTimeout(resolve, 30));
      if (cancelled) throw new Error('Operation cancelled.');
      progress({
        version: 1,
        id: 1,
        event: 'progress',
        phase: downloading ? 'downloading' : 'transcribing',
        percent: downloading && !known ? null : Math.floor((step / steps) * 100),
        ...(downloading
          ? {
              completedBytes: step * 1048576,
              totalBytes: known ? steps * 1048576 : null,
              bytesPerSecond: 1048576,
              secondsLeft: known ? steps - step : null,
            }
          : {}),
      });
    }
    if (scenario === 'failure') throw new Error('The internal engine exited unexpectedly.');
    if (scenario === 'exit-timeout' && !downloading)
      return { text: 'Recovered transcription.', workerExitTimedOut: true };
    if (request.action === 'download') {
      progress({ version: 1, id: 1, event: 'progress', phase: 'verifying', percent: null });
      models[request.preset] = scenario !== 'incomplete';
      return { available: true };
    }
    return {
      duration: 65,
      text: 'Example local transcription.\nSecond line.',
      replacedAudioMs: scenario === 'recovered' ? 21 : undefined,
    };
  }

  return {
    // Return data with the same preset source used by the real engine.
    async configuration(): Promise<Configuration> {
      return {
        cacheDir: '/fixture/models/faster-whisper',
        models: { ...models },
        presets,
      };
    },
    // A deterministic native-picker stand-in keeps browser flows reproducible.
    async chooseInput(): Promise<string> {
      return '/fixture/example.mp3';
    },
    perform,
    // Simulate an unavailable archive independently of the TXT destination.
    archive(request: ArchiveRequest) {
      if (scenario === 'archive-error' && request.action === 'create')
        throw new Error('Archive unavailable.');
      return fixtureArchive(request);
    },
    // The running fake promise rejects before another operation can begin.
    async cancel() {
      cancelled = true;
    },
    // Browser storage contains fixture evidence only, never real application data.
    async saveTranscript(target: string, text: string, policy: string, manual: boolean) {
      if (scenario === 'save-error') throw new Error('Cannot write the destination file.');
      let path = manual ? '/fixture/manual.txt' : target;
      if (policy === 'ask' && files.has(path)) return { conflict: path };
      for (let index = 2; policy === 'number' && files.has(path); index++)
        path = target.slice(0, -4) + ' (' + index + ').txt';
      files.add(path);
      localStorage.setItem('transcriber-fixture-export', text);
      return { saved: path };
    },
  };
}

// Persist simulated entries across reloads only in development browser scenarios.
function fixtureArchive(request: ArchiveRequest) {
  const items: Entry[] = JSON.parse(localStorage.getItem('test-archive') ?? '[]');
  if (request.action === 'list') {
    const query = request.query.toLowerCase();
    return {
      items: items.filter(({ metadata, recording }) =>
        [metadata.title, metadata.description, ...metadata.tags, recording.text].some((value) =>
          value.toLowerCase().includes(query),
        ),
      ),
      skipped: 0,
    };
  }
  if (request.action === 'create') {
    const { recording } = request;
    const id = String(Date.now());
    items.push({
      id,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      recording,
      model: presets[recording.preset].model,
      metadata: {
        title: recording.sourceName.slice(0, -4),
        description: '',
        tags: [],
        favorite: false,
      },
    });
    localStorage.setItem('test-archive', JSON.stringify(items));
    return id;
  }
  const item = items.find((entry) => entry.id === request.id);
  if (!item) throw new Error('Transcript unavailable.');
  if (request.action === 'read') return item;
  if (request.action === 'update') item.metadata = request.metadata;
  else items.splice(items.indexOf(item), 1);
  localStorage.setItem('test-archive', JSON.stringify(items));
  return request.action === 'delete' ? null : item.id;
}
