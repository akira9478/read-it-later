import Dexie, { type Table } from 'dexie';
import type { AppSettings, DigestItem } from '../types';

const ENV_SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const ENV_SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
const ENV_GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  defaultExpiryDays: 7,
  notebookLmUrl: 'https://notebooklm.google.com/',
  syncProvider: 'gist',
  autoSync: true,
  lastSyncedAt: 0,
  githubToken: '',
  githubUsername: '',
  gistId: '',
  gistUrl: '',
  supabaseUrl: ENV_SUPABASE_URL,
  supabaseAnonKey: ENV_SUPABASE_ANON_KEY,
  supabaseEmail: '',
  googleClientId: ENV_GOOGLE_CLIENT_ID,
  spreadsheetId: '',
  spreadsheetUrl: '',
};

export class DigestInboxDB extends Dexie {
  items!: Table<DigestItem, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('DigestInboxDB');
    this.version(1).stores({
      items: 'id, type, status, url, due_at, created_at, updated_at, deleted, sync_state, *tags',
      settings: 'id',
    });
  }
}

export const db = new DigestInboxDB();

export async function getSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('default');
  if (!existing) {
    await db.settings.put(DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS };
  }
  return {
    ...DEFAULT_SETTINGS,
    ...existing,
    supabaseUrl: existing.supabaseUrl || ENV_SUPABASE_URL,
    supabaseAnonKey: existing.supabaseAnonKey || ENV_SUPABASE_ANON_KEY,
    googleClientId: existing.googleClientId || ENV_GOOGLE_CLIENT_ID,
  };
}

export async function updateSettings(patch: Partial<Omit<AppSettings, 'id'>>): Promise<AppSettings> {
  const current = await getSettings();
  const next: AppSettings = { ...current, ...patch, id: 'default' };
  await db.settings.put(next);
  return next;
}

export async function getActiveItems(): Promise<DigestItem[]> {
  const all = await db.items.toArray();
  return all.filter((item) => !item.deleted);
}

export async function getAllItemsIncludingDeleted(): Promise<DigestItem[]> {
  return db.items.toArray();
}

export async function findDuplicateByUrl(cleanUrl: string): Promise<DigestItem | undefined> {
  if (!cleanUrl) return undefined;
  const matches = await db.items.where('url').equals(cleanUrl).toArray();
  return matches.find((item) => !item.deleted);
}

export async function createItem(item: DigestItem): Promise<DigestItem> {
  await db.items.put(item);
  return item;
}

export async function bulkCreateItems(items: DigestItem[]): Promise<void> {
  if (items.length === 0) return;
  await db.items.bulkPut(items);
}

export async function patchItem(
  id: string,
  patch: Partial<Omit<DigestItem, 'id'>>,
  options?: { markDirty?: boolean; touchUpdatedAt?: boolean }
): Promise<DigestItem | undefined> {
  const existing = await db.items.get(id);
  if (!existing) return undefined;

  const markDirty = options?.markDirty ?? true;
  const touchUpdatedAt = options?.touchUpdatedAt ?? true;

  const updated: DigestItem = {
    ...existing,
    ...patch,
    updated_at: touchUpdatedAt ? Date.now() : (patch.updated_at ?? existing.updated_at),
    sync_state: markDirty ? 'dirty' : (patch.sync_state ?? existing.sync_state),
  };
  await db.items.put(updated);
  return updated;
}

export async function softDeleteItem(id: string): Promise<DigestItem | undefined> {
  return patchItem(id, { deleted: true });
}

export async function restoreItem(id: string): Promise<DigestItem | undefined> {
  return patchItem(id, { deleted: false });
}

export async function replaceAllItems(items: DigestItem[]): Promise<void> {
  await db.transaction('rw', db.items, async () => {
    await db.items.clear();
    if (items.length > 0) {
      await db.items.bulkPut(items);
    }
  });
}

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
