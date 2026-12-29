/*
 * App.tsx
 * Compose the single-file workflow. Options are snapshotted at start; a ref guards
 * immediate duplicate actions before React rerenders. Native Rust enforces it too.
 */
import { useEffect, useRef, useState } from 'react';
import AppearanceSelect from '../components/AppearanceSelect';
import brandMark from '../assets/brand-mark.svg';
import * as desktop from '../services/desktop';
import { progressLabel, supportedInput } from '../domain/transcription';
import type { Configuration, DownloadProgress, Language, Preset } from '../domain/transcription';
import Sidebar, { type ArchiveStart } from '../features/archive/Sidebar';
import Archive from '../features/archive/Archive';
import InputPanel from '../features/transcription/InputPanel';
import ModelPanel from '../features/models/ModelPanel';
import Confirmation from '../components/Confirmation';

import Settings, { type Page } from '../features/settings/Settings';
import ResultPanel, { type Transcript } from '../features/transcription/ResultPanel';
import Icon from '../components/Icon';
import { defaults, destination, readPreferences, type Preferences } from '../domain/output';

interface Decision {
  title: string;
  message: string;
  label: string;
  action: () => void;
}

// Keep all orchestration local to the small application rather than a global store.
export default function App() {
  const [config, setConfig] = useState<Configuration | null>(null);
  const [input, setInput] = useState<string | null>(null);
  const [preset, setPreset] = useState<Preset>('Standard');
  const [language, setLanguage] = useState<Language>(defaults.language);
  const [preferences, setPreferences] = useState(defaults);
  const [documents, setDocuments] = useState('');
  const [archiveOpen, setArchiveOpen] = useState<ArchiveStart | null>(null);
  const [expanded, setExpanded] = useState(true);
  const shortcuts = preferences.history && !archiveOpen && desktop.nativeAvailable;
  const [settings, setSettings] = useState<Page | null>(null);
  const [result, setResult] = useState<Transcript | null>(null);
  const [download, setDownload] = useState<(DownloadProgress & { preset: Preset }) | null>(null);
  const [running, setRunning] = useState(false);
  const [time, setTime] = useState(() => new Date());
  const target = input ? destination(input, preferences, language, documents, time) : '';
  const unsaved = result && !result.saved && !result.archiveId;
  const shortcut = useRef<(manual: boolean) => void>(() => {});
  const progressRef = useRef<HTMLElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // Load the localized destination before committing a preference change.
  async function configure(next: Preferences, persist: boolean) {
    if (next.location === 'documents') setDocuments(await desktop.documentsFolder());
    if (persist) await desktop.preferences(JSON.stringify(next));
    setPreferences(next);
    if (!input || next.preset !== preferences.preset) setPreset(next.preset);
    if (!input || next.language !== preferences.language) setLanguage(next.language);
    setSettings(null);
    setError('');
  }

  const [busy, setBusy] = useState(true);
  const [stopping, setStopping] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [status, setStatus] = useState('Checking local models…');
  const [error, setError] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);
  const active = useRef(true);
  const mounted = useRef(true);
  const pending = useRef<Promise<void> | null>(null);
  const closing = useRef(false);
  const selectRef = useRef<(path: string) => void>(() => {});
  const closeRef = useRef<() => void>(() => {});

  // Reveal Stop and the progress track once, without following subsequent updates.
  const transcribing = running && !download;
  useEffect(() => {
    if (transcribing) progressRef.current?.scrollIntoView({ block: 'nearest' });
  }, [transcribing]);

  // Reveal the completed text even on a short window.
  useEffect(() => {
    if (result && !busy && !settings) resultRef.current?.scrollIntoView({ block: 'nearest' });
  }, [result, settings, busy]);
  // Display actual configuration and release the UI only after engine inspection ends.
  async function refresh() {
    const next = await desktop.configuration();
    if (mounted.current) setConfig(next);
    return next;
  }

  // Surface failure details while retaining the result and any previously saved file.
  function report(error: unknown) {
    if (mounted.current) setError(String(error instanceof Error ? error.message : error));
  }

  // Initial subscriptions have symmetric cleanup, including React StrictMode remounts.
  useEffect(() => {
    mounted.current = true;
    let disposed = false;
    // Delay inspection one microtask so StrictMode's discarded mount cannot start work.
    void Promise.resolve().then(async () => {
      if (disposed) return;
      try {
        if (desktop.nativeAvailable) {
          try {
            await configure(readPreferences(await desktop.preferences()), false);
          } catch (error) {
            setPreferences({ ...defaults, automatic: false });
            report(error);
          }
        }
        await refresh();
        if (!disposed) setStatus('Ready');
      } catch (failure) {
        if (!disposed) {
          report(failure);
          setStatus('Model check failed');
        }
      } finally {
        if (!disposed) {
          active.current = false;
          setBusy(false);
        }
      }
    });
    // Handle save shortcuts at window level even when the preview has focus.
    function key(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!event.repeat) shortcut.current(event.shiftKey);
      }
    }
    window.addEventListener('keydown', key);
    const drops = desktop.watchDrop((path) => selectRef.current(path));
    const closes = desktop.watchClose(() => closeRef.current(), report);
    void drops.catch(report);
    void closes.catch(report);
    return () => {
      window.removeEventListener('keydown', key);
      disposed = true;
      mounted.current = false;
      void drops.then((dispose) => dispose()).catch(() => {});
      void closes.then((dispose) => dispose()).catch(() => {});
    };
  }, []);

  // Selecting a new file preserves an unsaved result unless the user discards it.
  function select(path: string | null) {
    if (active.current || decision || settings || archiveOpen) return;
    if (path && !supportedInput(path)) {
      setError('Choose an MP3 or MP4 file.');
      return;
    }
    // Apply selection only after the replacement decision has been resolved.
    function apply() {
      setInput(path);
      setResult(null);
      setTime(new Date());
      if (!path || input) {
        setPreset(preferences.preset);
        setLanguage(preferences.language);
      }
      setError('');
      setStatus('Ready');
      setPercent(null);
    }
    if (unsaved)
      setDecision({
        title: 'Replace the unsaved transcription?',
        message:
          'Choose Save TXT first to keep the current result, or discard it to choose another file.',
        label: 'Discard result',
        action: apply,
      });
    else apply();
  }
  selectRef.current = select;

  // File dialog cancellation leaves both the current input and result untouched.
  async function choose() {
    try {
      const path = await desktop.chooseInput();
      if (path) select(path);
    } catch (failure) {
      report(failure);
    }
  }

  // Own one promise through engine completion and subsequent cache refresh.
  async function run(action: 'download' | 'transcribe', model = preset) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setStopping(false);
    setError('');
    setPercent(null);
    if (action === 'download') setDownload({ preset: model, phase: 'preparing', percent: null });
    else setStatus('Starting transcription…');
    setRunning(true);
    const started = new Date();
    if (action === 'transcribe') setTime(started);
    const request = { action, preset: model, language, input };
    let acceptingProgress = true;
    // Keep the current result until a replacement succeeds, including cancellation/errors.
    async function execute() {
      try {
        const result = await desktop.perform(request, (event) => {
          if (mounted.current && acceptingProgress) {
            if (action === 'download') setDownload({ ...event, preset: model });
            else {
              setPercent(event.percent);
              setStatus(progressLabel(event));
            }
          }
        });
        acceptingProgress = false;
        if (action === 'transcribe') {
          if (!result.text) throw new Error('The engine returned no transcription.');
          setRunning(false);
          const completed: Transcript = {
            text: result.text,
            replacedAudioMs: result.replacedAudioMs,
            target: destination(input!, preferences, language, documents, started),
            automatic: false,
          };
          // A forced shutdown leaves a reviewable preview with no automatic writes.
          if (result.workerExitTimedOut) {
            setResult({ ...completed, workerExitTimedOut: true });
            setPercent(null);
            setStatus('Transcript recovered for review');
            return;
          }
          if (preferences.history) {
            try {
              completed.archiveId = await desktop.archive({
                action: 'create',
                recording: {
                  sourceName: input!.split('/').at(-1)!,
                  language,
                  preset: model,
                  text: result.text,
                  duration: result.duration,
                },
              });
            } catch (failure) {
              completed.archiveError = String(failure);
            }
          }
          setResult(completed);
          setPercent(100);
          setStatus('Transcription complete');
          if (preferences.automatic) await write(completed, false);
        } else {
          setDownload({ preset: model, phase: 'verifying', percent: null });
          const checked = await refresh();
          if (!checked.models[model])
            throw new Error('The downloaded model is missing or incomplete.');
          setStatus('Model downloaded and ready');
        }
      } catch (failure) {
        const message = String(failure instanceof Error ? failure.message : failure);
        if (message === 'Operation cancelled.') setStatus('Operation cancelled');
        else {
          report(failure);
          setStatus('Operation failed');
        }
      } finally {
        acceptingProgress = false;
        setDownload(null);
        setRunning(false);
        active.current = false;
        if (mounted.current && !closing.current) {
          setBusy(false);
          setStopping(false);
        }
      }
    }
    pending.current = execute();
    await pending.current;
  }

  // Explicit replacement confirmation protects the existing unsaved result.
  function start() {
    if (unsaved)
      setDecision({
        title: 'Replace the unsaved transcription?',
        message:
          'A successful new transcription will replace this result. Save it first to keep a copy.',
        label: 'Start transcription',
        action: () => void run('transcribe'),
      });
    else void run('transcribe');
  }

  // Stop remains disabled until the original invocation acknowledges cancellation.
  async function stop() {
    setStopping(true);
    setStatus('Stopping…');
    try {
      await desktop.cancel();
    } catch (failure) {
      report(failure);
      setStopping(false);
    }
  }

  // The original target stays attached to the completed recording across retries.
  async function write(item: Transcript, manual: boolean, replace?: string) {
    try {
      const response = await desktop.saveTranscript(
        replace ?? item.target,
        item.text,
        replace ? 'replace' : manual ? 'ask' : preferences.collision,
        manual,
      );
      if (!response) return;
      if ('conflict' in response) {
        if (closing.current) return;
        setDecision({
          title: 'Replace existing TXT?',
          message:
            response.conflict +
            ' already exists. Cancel to keep it and choose Save TXT for another name.',
          label: 'Replace file',
          action: () => void save(false, item, response.conflict),
        });
        return;
      }
      setResult({ ...item, saved: response.saved, automatic: !manual && !replace, failed: false });
      setStatus('Transcription saved');
    } catch (error) {
      if (!item.saved) {
        setResult({ ...item, failed: true });
        setStatus('Transcription complete · not saved');
      }
      report(error);
    }
  }

  // Keep an outstanding native dialog or write inside the shutdown boundary.
  async function save(manual: boolean, item = result, replace?: string) {
    if (!item || active.current || settings || archiveOpen) return;
    active.current = true;
    setBusy(true);
    setError('');
    pending.current = write(item, manual || (!!item.workerExitTimedOut && !replace), replace);
    try {
      await pending.current;
    } finally {
      active.current = false;
      if (!closing.current) setBusy(false);
    }
  }
  shortcut.current = (manual) => {
    if (!decision && result) void save(manual || !!result.saved || !preferences.automatic);
  };

  // Keep archive writes and export dialogs inside the same shutdown boundary as TXT saves.
  async function archiveAction(action: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    pending.current = action();
    try {
      await pending.current;
    } finally {
      active.current = false;
      if (!closing.current) setBusy(false);
    }
  }

  // Native shutdown waits for the active invocation before destroying the window.
  async function finishClose() {
    if (closing.current) return;
    closing.current = true;
    try {
      await desktop.cancel();
      await pending.current;
      await desktop.close();
    } catch (failure) {
      closing.current = false;
      active.current = false;
      setBusy(false);
      report(failure);
    }
  }

  closeRef.current = () => {
    if (active.current || unsaved)
      setDecision({
        title: 'Close Straggler Transcriber?',
        message: active.current
          ? 'The active operation will be stopped. Any unsaved transcription will be discarded.'
          : 'The unsaved transcription will be discarded. Choose Save TXT first to keep it.',
        label: 'Close application',
        action: () => void finishClose(),
      });
    else void finishClose();
  };

  // Retry inspection without allowing a simultaneous download or transcription.
  async function retry() {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    try {
      await refresh();
      setStatus('Ready');
    } catch (failure) {
      report(failure);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  const transfer = download ? { ...download, stopping, onCancel: () => void stop() } : null;
  return (
    <main className="app-shell">
      <header>
        <img className="brand-icon" src={brandMark} alt="" />
        <div>
          <h1>Straggler Transcriber</h1>
          <p>Transcribe on your computer. Your recordings stay here.</p>
        </div>
        <div className="header-actions">
          <AppearanceSelect />
          {!settings && (
            <>
              {shortcuts && (
                <button
                  aria-label="Toggle sidebar"
                  title="Toggle sidebar"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  <Icon name="sidebar" />
                </button>
              )}
              <button
                disabled={busy || !desktop.nativeAvailable}
                onClick={() => setArchiveOpen(archiveOpen ? null : 'list')}
              >
                <Icon name={archiveOpen ? 'back' : 'transcripts'} />
                {archiveOpen ? 'Back' : 'Transcripts'}
              </button>
              <button
                className="settings-button"
                title="Settings"
                aria-label="Settings"
                disabled={busy || !desktop.nativeAvailable}
                onClick={() => setSettings('Transcription')}
              >
                <Icon name="settings" />
                <span>Settings</span>
              </button>
            </>
          )}
        </div>
      </header>
      {desktop.simulated && (
        <aside className="notice">
          Development scenario · simulated services and transcription · no inference
        </aside>
      )}
      {!desktop.nativeAvailable && (
        <aside className="notice">
          Interface preview · open the desktop application to transcribe local files.
        </aside>
      )}
      <div className="workspace">
        {shortcuts && expanded && !settings && (
          <Sidebar
            key={result?.archiveId}
            busy={busy}
            reset={() => select(null)}
            open={setArchiveOpen}
            read={(id) =>
              void archiveAction(async () => {
                const entry = await desktop.archive({ action: 'read', id });
                setArchiveOpen(entry);
              }).catch(report)
            }
          />
        )}
        <div className="work-area">
          {settings ? (
            <Settings
              transfer={transfer}
              preferences={preferences}
              initial={settings}
              input={input}
              busy={busy}
              config={config}
              onApply={(next) => configure(next, true)}
              onBack={() => {
                if (archiveOpen) setArchiveOpen('list');
                setSettings(null);
              }}
              onCheck={() => void retry()}
              onDownload={(model) => void run('download', model)}
              report={report}
            />
          ) : archiveOpen ? (
            <Archive
              initial={archiveOpen}
              enabled={preferences.history}
              busy={busy}
              run={archiveAction}
              onStorage={() => setSettings('Storage')}
              onDelete={(id) =>
                setResult((current) =>
                  current?.archiveId === id ? { ...current, archiveId: undefined } : current,
                )
              }
            />
          ) : (
            <>
              <InputPanel
                input={input}
                preset={preset}
                language={language}
                disabled={busy || !desktop.nativeAvailable}
                onChoose={() => void choose()}
                onPreset={setPreset}
                onLanguage={setLanguage}
              />
              <ModelPanel
                transfer={transfer}
                config={config}
                preset={preset}
                busy={busy}
                onDownload={() => void run('download')}
                onCheck={() => void retry()}
                onOpen={() => void desktop.openModelFolder().catch(report)}
              />
              {input && (
                <div className="output line">
                  <div>
                    <strong>
                      {preferences.automatic ? 'Save automatically' : 'Save manually'} · TXT
                      {preferences.history && ' · Keep in Transcripts'}
                    </strong>
                    <p className="file-path">{target}</p>
                  </div>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => setSettings('Output')}
                  >
                    Change…
                  </button>
                </div>
              )}
            </>
          )}
          {error && (!archiveOpen || settings) && (
            <section className="error" role="alert">
              <strong>Couldn’t complete the action</strong>
              <p>{error}</p>
              {!config && (
                <button disabled={busy} onClick={() => void retry()}>
                  Retry model check
                </button>
              )}
              <button className="text-button" onClick={() => setError('')}>
                Dismiss
              </button>
            </section>
          )}
          {!settings && !archiveOpen && (
            <div className="actions primary-actions">
              <button
                className="primary"
                disabled={busy || !input || !config?.models[preset]}
                onClick={start}
              >
                <Icon name="play" />
                Start transcription
              </button>
              {transcribing && (
                <button className="danger" disabled={stopping} onClick={() => void stop()}>
                  <Icon name="stop" />
                  {stopping ? 'Stopping…' : 'Stop'}
                </button>
              )}
            </div>
          )}
          <section
            ref={progressRef}
            className={transcribing ? 'progress-area active' : 'progress-area'}
            hidden={!!download || (!!archiveOpen && !settings)}
            aria-label="Operation progress"
            aria-busy={busy}
          >
            <p role="status">{status}</p>
            {busy && !download && (
              <progress
                aria-label="Transcription progress"
                max="100"
                value={percent ?? undefined}
              />
            )}
          </section>
          {!settings && !archiveOpen && result && (
            <div ref={resultRef}>
              <ResultPanel
                key={time.getTime()}
                result={result}
                busy={busy}
                save={(manual) => void save(manual)}
                reset={() => select(null)}
                report={report}
              />
            </div>
          )}
        </div>
      </div>
      <footer>Local transcription · Model downloads require an internet connection.</footer>
      {decision && (
        <Confirmation
          title={decision.title}
          message={decision.message}
          acceptLabel={decision.label}
          onCancel={() => setDecision(null)}
          onAccept={() => {
            const action = decision.action;
            setDecision(null);
            action();
          }}
        />
      )}
    </main>
  );
}
