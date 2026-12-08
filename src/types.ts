export type ItemType = 'youtube' | 'instagram' | 'article' | 'note';
export type ItemStatus = 'inbox' | 'done';
export type SyncState = 'synced' | 'dirty';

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
  sync_state: SyncState; // Local-only, not uploaded to Google Sheet
}

export interface AppSettings {
  id: 'default';
  defaultExpiryDays: number;
  notebookLmUrl: string;
  googleClientId: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  lastSyncedAt: number;
  userEmail: string;
}

export type StatusFilter = 'all_inbox' | 'fresh' | 'overdue' | 'done';
export type TypeFilter = 'all' | ItemType;
export type SortMode = 'urgency' | 'freshness';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}
