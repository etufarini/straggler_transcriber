/*
 * Archive.tsx
 * Browse local excerpts and fetch the complete record only for detail, copy
 * and export. The current transcription stays owned by App throughout.
 */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import Select from '../../components/Select';
import Confirmation from '../../components/Confirmation';
import { languages } from '../../domain/output';
import type { Entry, Listing, Metadata } from '../../domain/archive';
import * as desktop from '../../services/desktop';
import Editor from './Editor';
import './archive.css';

const orders = { newest: 'Newest first', oldest: 'Oldest first', title: 'Title A–Z' };

// Format timestamps in the local time zone without changing stored instants.
function stamp(time: number) {
  return new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

// Omit duration for older workers that did not measure decoded audio.
function summary(item: Entry) {
  const { language, duration } = item.recording;
  const length = duration == null ? '' : ` · ${Math.floor(duration / 60)}m ${duration % 60}s`;
  return stamp(item.createdAt) + length + ' · ' + languages[language];
}

// Keep filters in memory when returning from the selected transcript.
export default function Archive({
  enabled,
  busy,
  run,
  onStorage,
  onDelete,
}: {
  enabled: boolean;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  onStorage: () => void;
  onDelete: (id: string) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<keyof typeof orders>('newest');
  const [favorites, setFavorites] = useState(false);
  const [listing, setListing] = useState<Listing>();
  const [revision, setRevision] = useState(0);
  const [detail, setDetail] = useState<Entry>();
  const [editing, setEditing] = useState<Entry>();
  const [more, setMore] = useState<string>();
  const [deleting, setDeleting] = useState<Entry>();
  const [conflict, setConflict] = useState<{ item: Entry; path: string }>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    heading.current?.focus();
  }, [detail?.id]);

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(
      () => {
        void desktop
          .archive({ action: 'list', query })
          .then((next) => {
            if (!stale) setListing(next);
          })
          .catch((failure) => {
            if (!stale) setError(String(failure));
          });
      },
      query ? 180 : 0,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, revision]);

  // Surface failures without resetting the search or active detail.
  function perform(action: () => Promise<void>) {
    setNotice('');
    setError('');
    setMore(undefined);
    void run(action).catch((failure) => setError(String(failure)));
  }

  // Update the detail only after native persistence succeeds.
  async function update(item: Entry, metadata: Metadata) {
    await desktop.archive({ action: 'update', id: item.id, metadata });
    if (detail?.id === item.id) setDetail({ ...detail, metadata, updatedAt: Date.now() });
    setEditing(undefined);
    setRevision((value) => value + 1);
  }

  // The preview is never a substitute for the original text.
  async function full(item: Entry) {
    return detail?.id === item.id ? detail : desktop.archive({ action: 'read', id: item.id });
  }

  // Use the existing native collision check after the system file picker.
  async function exportText(item: Entry, replace?: string) {
    const entry = await full(item);
    const response = await desktop.saveTranscript(
      replace ?? entry.metadata.title + '.txt',
      entry.recording.text,
      replace ? 'replace' : 'ask',
      !replace,
    );
    if (!response) return;
    if ('conflict' in response) setConflict({ item: entry, path: response.conflict });
    else setNotice('Saved · ' + response.saved);
  }

  // Bind each action to its own record, independent of sorting and filtering.
  function actions(item: Entry) {
    const { metadata, id } = item;
    return (
      <div className="archive-buttons">
        <button
          disabled={busy}
          aria-label="Favorite"
          title="Favorite"
          aria-pressed={metadata.favorite}
          onClick={() => perform(() => update(item, { ...metadata, favorite: !metadata.favorite }))}
        >
          <Icon name="star" />
        </button>
        <button
          disabled={busy}
          aria-label="Export TXT"
          title="Export TXT"
          onClick={() => perform(() => exportText(item))}
        >
          <Icon name="download" />
          {detail && 'Export TXT'}
        </button>
        {!detail && (
          <button
            disabled={busy}
            aria-expanded={more === id}
            aria-label="More actions"
            title="More actions"
            onClick={() => setMore(more === id ? undefined : id)}
          >
            <Icon name="more" />
          </button>
        )}
      </div>
    );
  }

  // Expose secondary actions inline, keeping the keyboard order predictable.
  function secondary(item: Entry) {
    if (more !== item.id && !detail) return null;
    return (
      <div className="actions">
        {!detail && (
          <button disabled={busy} onClick={() => setEditing(item)}>
            <Icon name="edit" />
            Rename and edit
          </button>
        )}
        <button
          disabled={busy}
          onClick={() =>
            perform(async () => {
              await desktop.copyText((await full(item)).recording.text);
              setNotice('Copied');
            })
          }
        >
          <Icon name="copy" />
          Copy text
        </button>
        <button disabled={busy} className="danger" onClick={() => setDeleting(item)}>
          Delete
        </button>
      </div>
    );
  }

  const items = (listing?.items ?? []).filter((item) => !favorites || item.metadata.favorite);
  items.sort((a, b) =>
    order === 'title'
      ? a.metadata.title.localeCompare(b.metadata.title)
      : order === 'newest'
        ? b.createdAt - a.createdAt
        : a.createdAt - b.createdAt,
  );
  return (
    <section className="archive" aria-label="Saved transcripts">
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="available">
          {notice}
        </p>
      )}
      {detail ? (
        <>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => {
              setDetail(undefined);
              setMore(undefined);
              setNotice('');
            }}
          >
            ← Transcripts
          </button>
          <div className="result">
            <div className="line">
              <h2 ref={heading} tabIndex={-1}>
                <button
                  className="archive-title"
                  title="Rename and edit"
                  disabled={busy}
                  onClick={() => setEditing(detail)}
                >
                  {detail.metadata.title}
                  <Icon name="edit" size={16} />
                </button>
              </h2>
              {actions(detail)}
            </div>
            <p>{detail.metadata.description}</p>
            <p className="archive-tags">{detail.metadata.tags.join(' · ')}</p>
            <p>
              {summary(detail)} · {detail.recording.text.trim().split(/\s+/).length} words
            </p>
            <details>
              <summary>Recording details</summary>
              <p>Original file · {detail.recording.sourceName}</p>
              <p>
                Quality · {detail.recording.preset} · {detail.model}
              </p>
              <p>Last updated · {stamp(detail.updatedAt)}</p>
            </details>
            <textarea readOnly aria-label="Saved transcript" value={detail.recording.text} />
            {secondary(detail)}
          </div>
        </>
      ) : (
        <>
          <div className="line">
            <h2 ref={heading} tabIndex={-1}>
              Transcripts
            </h2>
            <span>{listing && `${items.length} ${items.length === 1 ? 'item' : 'items'}`}</span>
          </div>
          {!enabled && (
            <p className="notice">
              History is off. Existing transcripts remain available.{' '}
              <button className="text-button" disabled={busy} onClick={onStorage}>
                Open storage settings
              </button>
            </p>
          )}
          <div className="archive-filters">
            <input
              type="search"
              aria-label="Search transcripts"
              placeholder="Search transcripts…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button aria-pressed={favorites} onClick={() => setFavorites(!favorites)}>
              <Icon name="star" />
              Favorites
            </button>
            <Select label="Sort by" value={order} options={orders} onChange={setOrder} />
          </div>
          {!!listing?.skipped && (
            <p role="alert">{listing.skipped} unreadable entries skipped. Their files were kept.</p>
          )}
          {listing && !items.length && (
            <p className="sheet">
              {query || favorites ? 'No matching transcripts.' : 'No saved transcripts yet.'}
            </p>
          )}
          {items.map((item) => (
            <article key={item.id} className="archive-card" aria-label={item.metadata.title}>
              <div className="line">
                <button
                  className="archive-open"
                  disabled={busy}
                  onClick={() => perform(async () => setDetail(await full(item)))}
                >
                  <strong>{item.metadata.title}</strong>
                  <span>{summary(item)}</span>
                  <span className="excerpt">
                    {item.metadata.description || item.recording.text}
                  </span>
                  {!!item.metadata.tags.length && (
                    <span className="archive-tags">{item.metadata.tags.join(' · ')}</span>
                  )}
                </button>
                {actions(item)}
              </div>
              {secondary(item)}
            </article>
          ))}
        </>
      )}
      {editing && (
        <Editor
          initial={editing.metadata}
          busy={busy}
          onCancel={() => setEditing(undefined)}
          onSave={(metadata) => run(() => update(editing, metadata))}
        />
      )}
      {deleting && (
        <Confirmation
          title="Delete transcript?"
          message={`Remove “${deleting.metadata.title}” from this device’s archive? The recording and exported TXT files will be kept.`}
          acceptLabel="Delete transcript"
          onCancel={() => setDeleting(undefined)}
          onAccept={() => {
            setDeleting(undefined);
            perform(async () => {
              await desktop.archive({ action: 'delete', id: deleting.id });
              onDelete(deleting.id);
              setDetail(undefined);
              setRevision((value) => value + 1);
            });
          }}
        />
      )}
      {conflict && (
        <Confirmation
          title="Replace existing TXT?"
          message={conflict.path + ' already exists. Cancel to keep it.'}
          acceptLabel="Replace file"
          onCancel={() => setConflict(undefined)}
          onAccept={() => {
            setConflict(undefined);
            perform(() => exportText(conflict.item, conflict.path));
          }}
        />
      )}
    </section>
  );
}
