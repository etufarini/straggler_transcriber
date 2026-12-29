/*
 * ModelPanel.tsx
 * Present the selected model's actual availability and explicit download action.
 */
import { useEffect, useState, useRef } from 'react';
import Icon from '../../components/Icon';
import type { Configuration, DownloadProgress, Preset } from '../../domain/transcription';
import { presets, progressLabel } from '../../domain/transcription';

export interface Transfer extends DownloadProgress {
  preset: Preset;
  stopping: boolean;
  onCancel: () => void;
}

// Keep sizes and rates in the same binary units used in model settings.
function bytes(value: number) {
  const units = ['B', 'KiB', 'MiB', 'GiB'];
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return (index === 0 ? value : value.toFixed(1)) + ' ' + units[index];
}

// Round long estimates so their precision reflects changing throughput.
function remaining(seconds: number) {
  if (seconds < 60) return seconds + ' sec left';
  if (seconds < 3600) return Math.ceil(seconds / 60) + ' min left';
  return (seconds / 3600).toFixed(1) + ' hr left';
}

// Discard stale rate estimates if network updates stall.
function DownloadBar({ transfer }: { transfer: Transfer }) {
  const track = useRef<HTMLProgressElement>(null);
  // Only the initial mount should bring the transfer into view.
  useEffect(() => {
    track.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setExpired(false);
    const timer = setTimeout(() => setExpired(true), 5000);
    return () => clearTimeout(timer);
  }, [transfer.completedBytes, transfer.bytesPerSecond, transfer.secondsLeft]);
  const { percent, completedBytes, totalBytes, bytesPerSecond, secondsLeft } = transfer;
  return (
    <>
      <p className="line">
        <span role="status">{transfer.stopping ? 'Cancelling…' : progressLabel(transfer)}</span>
        {percent !== null && <span>{percent}%</span>}
      </p>
      <progress
        ref={track}
        aria-label="Model download progress"
        max="100"
        value={percent ?? undefined}
      />
      {completedBytes !== undefined && (
        <div className="metrics">
          <span>
            {bytes(completedBytes)}
            {totalBytes ? ' / ' + bytes(totalBytes) : ''}
          </span>
          {!expired && !!bytesPerSecond && <span>{bytes(bytesPerSecond)}/s</span>}
          {!expired && !!secondsLeft && <span>About {remaining(secondsLeft)}</span>}
        </div>
      )}
    </>
  );
}

// Download is offered separately from transcription and disabled while any work runs.
export default function ModelPanel({
  compact = false,
  transfer,
  config,
  preset,
  busy,
  onDownload,
  onCheck,
  onOpen,
}: {
  compact?: boolean;
  transfer: Transfer | null;
  config: Configuration | null;
  preset: Preset;
  busy: boolean;
  onDownload: () => void;
  onCheck: () => void;
  onOpen: () => void;
}) {
  const active = transfer?.preset === preset ? transfer : null;
  const available = config?.models[preset];
  if (compact && !active && available)
    return (
      <p className="available offline">
        <Icon name="check" />
        Ready for offline transcription
      </p>
    );
  return (
    <section className="model-panel" aria-label="Model availability">
      <div className="model-info">
        {compact ? (
          <strong>{preset} model</strong>
        ) : (
          <span className="eyebrow">MODEL · {(config?.presets ?? presets)[preset].model}</span>
        )}
        {active ? (
          <DownloadBar transfer={active} />
        ) : (
          <p className={available ? 'available' : ''}>
            {config
              ? available
                ? 'Available locally'
                : 'Missing or incomplete'
              : 'Checking local models…'}
          </p>
        )}
        {config && !active && !available && (
          <small>An internet connection is required to download this model.</small>
        )}
        {!compact && config && !active && (
          <button className="text-button" title={config.cacheDir} onClick={onOpen}>
            Open model folder
          </button>
        )}
      </div>
      {active ? (
        <button className="danger" disabled={active.stopping} onClick={active.onCancel}>
          <Icon name="stop" />
          Cancel
        </button>
      ) : (
        <button disabled={busy || !config} onClick={available ? onCheck : onDownload}>
          {!available && <Icon name="download" />}
          {available ? 'Check model' : 'Download model'}
        </button>
      )}
    </section>
  );
}
