/*
 * InputPanel.tsx
 * Keep file selection and the existing preset/language controls together.
 */
import type { Language, Preset } from '../../domain/transcription';
import Select from '../../components/Select';
import Icon from '../../components/Icon';
import { qualities, languages } from '../../domain/output';

// Native drag/drop is handled by the desktop service; this panel remains renderer-only.
export default function InputPanel({
  input,
  preset,
  language,
  disabled,
  onChoose,
  onPreset,
  onLanguage,
}: {
  input: string | null;
  preset: Preset;
  language: Language;
  disabled: boolean;
  onChoose: () => void;
  onPreset: (value: Preset) => void;
  onLanguage: (value: Language) => void;
}) {
  return (
    <section aria-label="Transcription options">
      <div className="drop-area">
        <svg className="file-symbol" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M4 17v6m6-12v18m6-24v30m6-22v14m6-18v22m6-15v8" />
        </svg>
        <h2>{input ? input.split(/[\\/]/).at(-1) : 'Choose a recording'}</h2>
        <p>
          {input
            ? 'Ready to transcribe on this computer.'
            : 'Drop an MP3 or MP4 here, or choose a file.'}
        </p>
        {input && (
          <p className="file-path" title={input}>
            {input}
          </p>
        )}
        <button disabled={disabled} onClick={onChoose}>
          <Icon name="folder" />
          {input ? 'Choose another file' : 'Choose MP3/MP4 file'}
        </button>
      </div>
      <div className="options">
        <Select
          label="Transcription quality"
          options={qualities}
          value={preset}
          disabled={disabled}
          onChange={onPreset}
        />
        <Select
          label="Language"
          options={languages}
          value={language}
          disabled={disabled}
          onChange={onLanguage}
        />
      </div>
    </section>
  );
}
