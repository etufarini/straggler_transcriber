/*
 * Sidebar.tsx
 * Show shortcuts only while history is enabled. Keep full text out of navigation.
 */
import { useEffect, useState } from 'react';
import Icon from '../../components/Icon';
import * as desktop from '../../services/desktop';
import type { Entry } from '../../domain/archive';

export type ArchiveStart = 'list' | 'search' | 'favorites' | Entry;

// Refresh after returning from the archive or saving a new record.
export default function Sidebar({
  busy,
  reset,
  open,
  read,
}: {
  busy: boolean;
  reset: () => void;
  open: (start: ArchiveStart) => void;
  read: (id: string) => void;
}) {
  const [recent, setRecent] = useState<{ id: string; title: string }[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stale = false;
    void desktop
      .archive({ action: 'list', query: '' })
      .then(({ items }) => {
        if (!stale)
          setRecent(
            items
              .sort((a, b) => b.createdAt - a.createdAt)
              .slice(0, 6)
              .map(({ id, metadata }) => ({ id, title: metadata.title })),
          );
      })
      .catch(() => {
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
    };
  }, []);
  return (
    <nav className="sidebar" aria-label="Transcript shortcuts">
      <button disabled={busy} onClick={reset}>
        <Icon name="plus" />
        New transcript
      </button>
      <button disabled={busy} onClick={() => open('search')}>
        <Icon name="search" />
        Search
      </button>
      <button disabled={busy} onClick={() => open('favorites')}>
        <Icon name="star" />
        Favorites
      </button>
      <h2>Recent</h2>
      {failed ? (
        <p role="alert">Could not load recent transcripts.</p>
      ) : (
        recent.length === 0 && <p>No recent transcripts</p>
      )}
      {recent.map(({ id, title }) => (
        <button key={id} disabled={busy} title={title} onClick={() => read(id)}>
          <Icon name="file" />
          <span dir="auto">{title}</span>
        </button>
      ))}
    </nav>
  );
}
