import {
  getAllItemsIncludingDeleted,
  getSettings,
  replaceAllItems,
  updateSettings,
} from '../db/database';
import type { DigestItem, ItemStatus, ItemType } from '../types';

export const SPREADSHEET_TITLE = 'Digest_Inbox_DB';
export const GOOGLE_OAUTH_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const SHEET_HEADERS = [
  'id',
  'type',
  'title',
  'url',
  'domain',
  'content_md',
  'tags',
  'status',
  'due_at',
  'created_at',
  'updated_at',
  'deleted',
] as const;

const TOKEN_STORAGE_KEY = 'digest_inbox_google_token_v1';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { type: string; message?: string }) => void;
          }) => GoogleTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export interface SyncResult {
  mergedCount: number;
  pulledCount: number;
  pushedCount: number;
  spreadsheetId: string;
  spreadsheetUrl: string;
  syncedAt: number;
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('瀏覽器環境不可用'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('無法載入 Google Identity Services')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('無法載入 Google Identity Services，請確認網路連線'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export function getValidAccessToken(): string | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    // Leave 60s safety buffer
    if (parsed.accessToken && parsed.expiresAt > Date.now() + 60_000) {
      return parsed.accessToken;
    }
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function saveAccessToken(accessToken: string, expiresInSeconds: number): void {
  const payload: StoredToken = {
    accessToken,
    expiresAt: Date.now() + expiresInSeconds * 1000,
  };
  sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(payload));
}

export function clearAccessToken(): void {
  const token = getValidAccessToken();
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // Ignore revoke errors
    }
  }
}

export async function requestGoogleAccessToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = ''
): Promise<string> {
  if (!clientId.trim()) {
    throw new Error('請先在「設定」中填入 Google OAuth Client ID');
  }

  await loadGisScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth 模組初始化失敗');
  }

  return new Promise((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: GOOGLE_OAUTH_SCOPE,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
          return;
        }
        if (!response.access_token) {
          reject(new Error('未取得 Google Access Token'));
          return;
        }
        saveAccessToken(response.access_token, response.expires_in ?? 3600);
        resolve(response.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || 'Google 登入視窗已關閉或授權失敗'));
      },
    });

    tokenClient.requestAccessToken({ prompt });
  });
}

async function googleFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 401) {
    clearAccessToken();
    throw new Error('AUTH_EXPIRED');
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(`Google API 錯誤 (${response.status}): ${errorText.slice(0, 200)}`);
  }

  return (await response.json()) as T;
}

async function findExistingSpreadsheet(
  token: string
): Promise<{ id: string; url: string } | null> {
  const q = encodeURIComponent(
    `name='${SPREADSHEET_TITLE}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc&pageSize=5`;

  try {
    const data = await googleFetch<{
      files?: Array<{ id: string; name: string; webViewLink?: string }>;
    }>(url, token);
    const first = data.files?.[0];
    if (!first?.id) return null;
    return {
      id: first.id,
      url: first.webViewLink || `https://docs.google.com/spreadsheets/d/${first.id}/edit`,
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'AUTH_EXPIRED') throw err;
    // Drive API may not be enabled in some Google Cloud projects; fallback to creating spreadsheet
    return null;
  }
}

async function createDigestSpreadsheet(token: string): Promise<{ id: string; url: string }> {
  const created = await googleFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
  }>('https://sheets.googleapis.com/v4/spreadsheets', token, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: SPREADSHEET_TITLE,
      },
      sheets: [
        {
          properties: {
            title: 'Digest_Inbox',
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  const spreadsheetUrl =
    created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // Write initial header row A1:L1
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A1:L1?valueInputOption=RAW`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: 'A1:L1',
        majorDimension: 'ROWS',
        values: [[...SHEET_HEADERS]],
      }),
    }
  );

  return { id: spreadsheetId, url: spreadsheetUrl };
}

export async function ensureSpreadsheet(token: string): Promise<{ id: string; url: string }> {
  const settings = await getSettings();

  if (settings.spreadsheetId) {
    try {
      const check = await googleFetch<{ spreadsheetId: string; spreadsheetUrl?: string }>(
        `https://sheets.googleapis.com/v4/spreadsheets/${settings.spreadsheetId}?fields=spreadsheetId,spreadsheetUrl`,
        token
      );
      const url =
        check.spreadsheetUrl ||
        settings.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${check.spreadsheetId}/edit`;
      if (url !== settings.spreadsheetUrl) {
        await updateSettings({ spreadsheetUrl: url });
      }
      return { id: check.spreadsheetId, url };
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_EXPIRED') throw err;
      // Spreadsheet might have been deleted or belongs to a different account; re-discover/create
    }
  }

  const discovered = await findExistingSpreadsheet(token);
  const target = discovered ?? (await createDigestSpreadsheet(token));

  await updateSettings({
    spreadsheetId: target.id,
    spreadsheetUrl: target.url,
  });

  return target;
}

function normalizeType(value: unknown): ItemType {
  if (value === 'youtube' || value === 'instagram' || value === 'article' || value === 'note') {
    return value;
  }
  return 'article';
}

function normalizeStatus(value: unknown): ItemStatus {
  return value === 'done' ? 'done' : 'inbox';
}

function parseBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.trim().toUpperCase() === 'TRUE';
  return Boolean(value);
}

function parseNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function sheetRowToItem(row: unknown[]): DigestItem | null {
  const id = String(row[0] ?? '').trim();
  if (!id || id === 'id') return null;

  const tagsRaw = String(row[6] ?? '').trim();
  const tags = tagsRaw
    ? tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const createdAt = parseNumber(row[9], Date.now());
  const updatedAt = parseNumber(row[10], createdAt);

  return {
    id,
    type: normalizeType(row[1]),
    title: String(row[2] ?? ''),
    url: String(row[3] ?? ''),
    domain: String(row[4] ?? ''),
    content_md: String(row[5] ?? ''),
    tags,
    status: normalizeStatus(row[7]),
    due_at: parseNumber(row[8], 0),
    created_at: createdAt,
    updated_at: updatedAt,
    deleted: parseBoolean(row[11]),
    sync_state: 'synced',
  };
}

export function itemToSheetRow(item: DigestItem): Array<string | number | boolean> {
  return [
    item.id,
    item.type,
    item.title,
    item.url,
    item.domain,
    item.content_md,
    item.tags.join(','),
    item.status,
    item.due_at,
    item.created_at,
    item.updated_at,
    item.deleted,
  ];
}

export async function syncWithGoogleSheet(token: string): Promise<SyncResult> {
  const { id: spreadsheetId, url: spreadsheetUrl } = await ensureSpreadsheet(token);

  // 1. Fetch all remote rows (A2:L)
  const getResp = await googleFetch<{ values?: unknown[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A2:L?valueRenderOption=UNFORMATTED_VALUE`,
    token
  );

  const remoteItems = (getResp.values ?? [])
    .map(sheetRowToItem)
    .filter((item): item is DigestItem => item !== null);

  // 2. Load all local items (including soft-deleted rows)
  const localItems = await getAllItemsIncludingDeleted();

  // 3. Last-Write-Wins merge by id (comparing updated_at)
  const localMap = new Map<string, DigestItem>();
  for (const item of localItems) {
    localMap.set(item.id, item);
  }

  const remoteMap = new Map<string, DigestItem>();
  for (const item of remoteItems) {
    remoteMap.set(item.id, item);
  }

  const allIds = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);
  const merged: DigestItem[] = [];
  let pulledCount = 0;
  let pushedCount = 0;

  for (const id of allIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    if (local && remote) {
      if (remote.updated_at > local.updated_at) {
        merged.push({ ...remote, sync_state: 'synced' });
        pulledCount++;
      } else {
        merged.push({ ...local, sync_state: 'synced' });
        if (local.updated_at > remote.updated_at || local.sync_state === 'dirty') {
          pushedCount++;
        }
      }
    } else if (remote) {
      merged.push({ ...remote, sync_state: 'synced' });
      pulledCount++;
    } else if (local) {
      merged.push({ ...local, sync_state: 'synced' });
      pushedCount++;
    }
  }

  // Stable order: newest created_at first
  merged.sort((a, b) => b.created_at - a.created_at);

  // 4. Write merged dataset back to IndexedDB
  await replaceAllItems(merged);

  // 5. Overwrite entire Google Sheet in a single request (header + all rows)
  const allRows: Array<Array<string | number | boolean>> = [
    [...SHEET_HEADERS],
    ...merged.map(itemToSheetRow),
  ];
  const endRow = Math.max(1, allRows.length);
  const range = `A1:L${endRow}`;

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=RAW`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values: allRows,
      }),
    }
  );

  const syncedAt = Date.now();
  await updateSettings({
    spreadsheetId,
    spreadsheetUrl,
    lastSyncedAt: syncedAt,
  });

  return {
    mergedCount: merged.length,
    pulledCount,
    pushedCount,
    spreadsheetId,
    spreadsheetUrl,
    syncedAt,
  };
}
