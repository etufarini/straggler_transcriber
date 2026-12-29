/*
 * Settings.tsx
 * Edit a local draft without changing a recording or its completed export.
 */
import { useState } from 'react';
import { version } from '../../../package.json';
import Select from '../../components/Select';
import Icon from '../../components/Icon';
import ModelPanel, { type Transfer } from '../models/ModelPanel';
import {
  collisions,
  destination,
  languages,
  locations,
  names,
  qualities,
  type Preferences,
} from '../../domain/output';
import type { Configuration, Preset } from '../../domain/transcription';
import * as desktop from '../../services/desktop';

const pages = ['Transcription', 'Output', 'Models', 'Storage', 'About'] as const;
export type Page = (typeof pages)[number];

// Downloads are explicit operations and remain independent of unapplied preferences.
export default function Settings({
  transfer,
  initial,
  preferences,
  input,
  config,
  busy,
  onApply,
  onBack,
  onDownload,
  onCheck,
  report,
}: {
  transfer: Transfer | null;
  initial: Page;
  preferences: Preferences;
  input: string | null;
  config: Configuration | null;
  busy: boolean;
  onApply: (next: Preferences) => Promise<void>;
  onBack: () => void;
  onDownload: (preset: Preset) => void;
  onCheck: () => void;
  report: (error: unknown) => void;
}) {
  const [page, setPage] = useState(initial);
  const [draft, setDraft] = useState(preferences);
  const [saving, setSaving] = useState(false);
  const locked = busy || saving;
  // Commit a custom location only when the picker returns a folder.
  async function location(value: Preferences['location']) {
    try {
      if (value === 'custom') {
        const folder = await desktop.chooseFolder();
        if (folder) setDraft({ ...draft, folder, location: value });
      } else setDraft({ ...draft, location: value, folder: '' });
    } catch (error) {
      report(error);
    }
  }
  // Keep the draft available after failed writes.
  async function apply() {
    setSaving(true);
    try {
      await onApply(draft);
    } catch (error) {
      report(error);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="settings">
      <nav aria-label="Settings">
        {pages.map((name) => (
          <button
            key={name}
            disabled={locked}
            aria-current={page === name ? 'page' : undefined}
            onClick={() => setPage(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      <section className="sheet">
        <h2>{page}</h2>
        {page === 'Transcription' && (
          <>
            <p>Defaults for new recordings</p>
            <Select
              label="Transcription quality"
              value={draft.preset}
              options={qualities}
              onChange={(preset) => setDraft({ ...draft, preset })}
            />
            <Select
              label="Language"
              value={draft.language}
              options={languages}
              onChange={(language) => setDraft({ ...draft, language })}
            />
          </>
        )}
        {page === 'Output' && (
          <>
            <label className="toggle">
              Save transcriptions automatically
              <input
                type="checkbox"
                role="switch"
                checked={draft.automatic}
                onChange={(e) => setDraft({ ...draft, automatic: e.target.checked })}
              />
            </label>
            <p>Check who can access shared or synced folders before saving.</p>
            <Select
              label="Save location"
              value={draft.location}
              options={locations}
              onChange={(value) => void location(value)}
            />
            {draft.location === 'custom' && (
              <p>
                {draft.folder}{' '}
                <button className="text-button" onClick={() => void location('custom')}>
                  Change…
                </button>
              </p>
            )}
            <Select
              label="File name"
              value={draft.naming}
              options={names}
              onChange={(naming) => setDraft({ ...draft, naming })}
            />
            <p>
              Preview ·{' '}
              {destination(input ?? '/Recording.mp3', draft, draft.language, '', new Date())
                .split('/')
                .at(-1)}
            </p>
            <Select
              label="If a file already exists"
              value={draft.collision}
              options={collisions}
              onChange={(collision) => setDraft({ ...draft, collision })}
            />
          </>
        )}
        {page === 'Models' &&
          (Object.keys(qualities) as Preset[]).map((name) => {
            const model = config?.presets[name].model;
            const size = name === 'Standard' ? '870 MiB' : '4 GiB';
            return (
              <div key={name}>
                <h3>
                  {name}
                  {model && ' · about ' + size}
                </h3>
                <ModelPanel
                  transfer={transfer}
                  config={config}
                  busy={locked}
                  preset={name}
                  onDownload={() => onDownload(name)}
                  onCheck={onCheck}
                  onOpen={() => void desktop.openModelFolder().catch(report)}
                />
              </div>
            );
          })}
        {page === 'Storage' && (
          <>
            <label className="toggle">
              Keep transcript history
              <input
                type="checkbox"
                role="switch"
                checked={draft.history}
                onChange={(event) => setDraft({ ...draft, history: event.target.checked })}
              />
            </label>
            <p>
              Save future transcripts and recording names on this device. Turning this off keeps
              existing entries. Manage them in Transcripts.
            </p>
            <p>
              History files include text and filenames. Anyone with access to your account or
              backups may be able to read them.
            </p>
            <p>Use Output to choose where to save TXT files.</p>
          </>
        )}
        {page === 'About' && (
          <>
            <h3>Straggler Transcriber {version}</h3>
            <p>Local MP3 and MP4 transcription with Cohere Transcribe 2.</p>
            <p>
              Recordings stay on this device. Only explicit model downloads require a connection.
            </p>
            <p>Apache License 2.0</p>
            <div className="actions">
              <button onClick={() => void desktop.projectPage(false).catch(report)}>GitHub</button>
              <button onClick={() => void desktop.projectPage(true).catch(report)}>
                User guide
              </button>
            </div>
          </>
        )}
        <div className="actions">
          <button disabled={locked} onClick={onBack}>
            <Icon name="back" />
            Back
          </button>
          <button className="primary" disabled={locked} onClick={() => void apply()}>
            Apply changes
          </button>
        </div>
      </section>
    </div>
  );
}
