/*
 * archive.ts
 * Keep editable labels separate from the original recording and engine output.
 */
import type { Language, Preset } from './transcription';

export interface Recording {
  sourceName: string;
  language: Language;
  preset: Preset;
  text: string;
  duration?: number | null;
}

export interface Metadata {
  title: string;
  description: string;
  tags: string[];
  favorite: boolean;
}

export interface Entry {
  id: string;
  createdAt: number;
  updatedAt: number;
  model: string;
  metadata: Metadata;
  recording: Recording;
}

export interface Listing {
  items: Entry[];
  skipped: number;
}

export type ArchiveRequest =
  | { action: 'create'; recording: Recording }
  | { action: 'list'; query: string }
  | { action: 'read' | 'delete'; id: string }
  | { action: 'update'; id: string; metadata: Metadata };
