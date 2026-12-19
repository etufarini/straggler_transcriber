/*
 * Editor.tsx
 * Keep edits in a modal draft until the archive acknowledges the write.
 */
import { useEffect, useRef, useState } from 'react';
import type { Metadata } from '../../domain/archive';

// Only personal labels are editable. Commas separate tags and duplicates collapse.
export default function Editor({
  initial,
  busy,
  onCancel,
  onSave,
}: {
  initial: Metadata;
  busy: boolean;
  onCancel: () => void;
  onSave: (metadata: Metadata) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [tags, setTags] = useState(initial.tags.join(', '));
  const [favorite, setFavorite] = useState(initial.favorite);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector('input')?.select();
    return () => element.close();
  }, []);
  // Keep the draft and focus available on validation or storage failures.
  async function submit() {
    const labels = [
      ...new Set(
        tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ];
    if (
      !title.trim() ||
      /[/\\]/.test(title) ||
      new TextEncoder().encode(title.trim()).length > 245
    ) {
      setError('Enter a shorter title without slashes.');
      return;
    }
    if (labels.length > 20 || labels.some((tag) => [...tag].length > 40)) {
      setError('Use up to 20 tags of 40 characters each.');
      return;
    }
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        tags: labels,
        favorite,
      });
    } catch (failure) {
      setError(String(failure));
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="edit-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <form
        className="archive-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h2 id="edit-title">Edit transcript details</h2>
        <label>
          Title
          <input dir="auto" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Description
          <textarea
            dir="auto"
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label>
          Tags (comma-separated)
          <input dir="auto" value={tags} onChange={(e) => setTags(e.target.value)} />
        </label>
        <label className="toggle">
          Favorite
          <input
            type="checkbox"
            checked={favorite}
            onChange={(e) => setFavorite(e.target.checked)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            Save changes
          </button>
        </div>
      </form>
    </dialog>
  );
}
