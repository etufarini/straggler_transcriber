/*
 * fixtures.ts
 * Clearly labelled development scenarios for browser interaction tests. This
 * module is dynamically imported only in development and never used for inference.
 */
import { presets } from '../domain/transcription';
import type { Configuration, Operation, Progress, Result } from '../domain/transcription';

// Keep fake state per page so browser checks cannot use personal models or data.
export function createFixture(scenario: string) {
  if (
    ![
      'ready',
      'missing',
      'failure',
      'slow',
      'save-error',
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
    if (request.action === 'download') {
      progress({ version: 1, id: 1, event: 'progress', phase: 'verifying', percent: null });
      models[request.preset] = scenario !== 'incomplete';
      return { available: true };
    }
    return { text: 'Example local transcription.\nSecond line.' };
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
