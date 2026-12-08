export type ItemType = 'youtube' | 'instagram' | 'facebook' | 'article' | 'note';
export type ItemStatus = 'inbox' | 'done';
export type SyncState = 'synced' | 'dirty';
export type SyncProvider = 'gist' | 'supabase' | 'google';

export interface DigestItem {
  id: string;
  type: ItemType;
  title: string;
  url: string;
  domain: string;
  content_md: string;
  tags: string[];
  status: ItemStatus;
  due_at: number; // ms timestamp; 0 means permanent (常駐)
  created_at: number; // ms timestamp
  updated_at: number; // ms timestamp
  deleted: boolean;
  sync_state: SyncState; // Local-only, not uploaded to cloud
}

export interface AppSettings {
  id: 'default';
  defaultExpiryDays: number;
  notebookLmUrl: string;
  syncProvider: SyncProvider;
  autoSync: boolean;
  lastSyncedAt: number;
  // Provider 1: GitHub Gist
  githubToken: string;
  githubUsername: string;
  gistId: string;
  gistUrl: string;
  // Provider 2: Supabase
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseEmail: string;
  // Provider 3: Google Sheets
  googleClientId: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
}

export type ListView = 'active' | 'saved' | 'done';
export type TypeFilter = 'all' | ItemType;
export type SortMode = 'newest' | 'urgency' | 'freshness';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}
