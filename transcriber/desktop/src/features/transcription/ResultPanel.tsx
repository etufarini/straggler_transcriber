/*
 * ResultPanel.tsx
 * Keep the actual saved path, text and recovery actions visible together.
 */
import { useState } from 'react';
import Icon from '../../components/Icon';
import * as desktop from '../../services/desktop';

export interface Transcript {
  summary: string;
  text: string;
  replacedAudioMs?: number;
  target: string;
  saved?: string;
  archiveId?: string;
  archiveError?: string;
  automatic: boolean;
  failed?: boolean;
  workerExitTimedOut?: boolean;
}

// A failed secondary action cannot erase a previous successful export.
export default function ResultPanel({
  result,
  busy,
  save,
  reset,
  report,
}: {
  result: Transcript;
  busy: boolean;
  save: (manual: boolean) => void;
  reset: () => void;
  report: (error: unknown) => void;
}) {
  const [copied, setCopied] = useState(false);
  const path = result.saved;
  // Mark success only when the OS accepted the text.
  async function copy() {
    try {
      await desktop.copyText(result.text);
      setCopied(true);
    } catch (error) {
      report(error);
    }
  }
  return (
    <section className="result" aria-label="Transcript">
      <div className="line">
        <div>
          <h2>Transcript</h2>
          <p className="file-path">{result.summary}</p>
        </div>
        <button onClick={() => void copy()}>
          <Icon name="copy" />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {result.replacedAudioMs !== undefined && (
        <p className="notice" role="alert">
          Replaced {result.replacedAudioMs} ms of damaged audio with silence. Some speech may be
          missing.
        </p>
      )}
      {result.archiveId && <p className="available">Saved in Transcripts</p>}
      {result.archiveError && (
        <p role="alert">Could not save in Transcripts. {result.archiveError}</p>
      )}
      {result.workerExitTimedOut && !path && (
        <p className="notice" role="alert">
          The engine took too long to close. Your transcript is only in memory. Review it and choose
          Save TXT to keep it.
        </p>
      )}
      <textarea dir="auto" readOnly aria-label="Transcription preview" value={result.text} />
      {path ? (
        <>
          <p className="available">
            {result.automatic ? 'Saved automatically' : 'Saved'} · {path.split('/').at(-1)}
          </p>
          <p className="file-path">{path}</p>
        </>
      ) : (
        <p>
          {busy
            ? 'Saving…'
            : result.failed
              ? 'Could not save the TXT. Your text is still available.'
              : result.archiveId
                ? 'No TXT exported'
                : 'Unsaved transcription'}
        </p>
      )}
      <div className="actions">
        {path && (
          <>
            <button
              className="primary"
              onClick={() => void desktop.openExport(path, false).catch(report)}
            >
              <Icon name="file" />
              Open TXT
            </button>
            <button onClick={() => void desktop.openExport(path, true).catch(report)}>
              <Icon name="folder" />
              {navigator.platform.startsWith('Mac') ? 'Show in Finder' : 'Show in Folder'}
            </button>
          </>
        )}
        {!path && result.failed && (
          <button disabled={busy} onClick={() => save(false)}>
            Retry
          </button>
        )}
        <button disabled={busy} className={path ? '' : 'primary'} onClick={() => save(true)}>
          <Icon name="save" />
          {path ? 'Save as…' : 'Save TXT'}
        </button>
      </div>
      <button disabled={busy} onClick={reset}>
        New transcription
      </button>
    </section>
  );
}
