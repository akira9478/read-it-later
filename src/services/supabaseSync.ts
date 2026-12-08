import {
  getAllItemsIncludingDeleted,
  getSettings,
  replaceAllItems,
  updateSettings,
} from '../db/database';
import type { DigestItem } from '../types';
import { mergeItemsLWW, sanitizeRemoteItem, toCloudRecord } from './syncMerge';

export const SUPABASE_TABLE = 'read_it_later_items';

export const SUPABASE_SETUP_SQL = `-- 在 Supabase SQL Editor 執行一次即可建立資料表與個人隔離權限 (RLS)
create table if not exists public.read_it_later_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  type text not null default 'article',
  title text not null default '',
  url text not null default '',
  domain text not null default '',
  content_md text not null default '',
  tags jsonb not null default '[]'::jsonb,
  status text not null default 'inbox',
  due_at bigint not null default 0,
  created_at bigint not null default 0,
  updated_at bigint not null default 0,
  deleted boolean not null default false,
  primary key (user_id, id)
);

alter table public.read_it_later_items enable row level security;

drop policy if exists "Users manage own read_it_later_items" on public.read_it_later_items;
create policy "Users manage own read_it_later_items"
  on public.read_it_later_items
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);`;

const SESSION_STORAGE_KEY = 'read_it_later_supabase_session_v1';

export interface SupabaseSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  userId: string;
  email: string;
}

export interface SupabaseSyncResult {
  mergedCount: number;
  pulledCount: number;
  pushedCount: number;
  email: string;
  syncedAt: number;
}

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

export function getStoredSupabaseSession(): SupabaseSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SupabaseSession;
    if (!parsed.accessToken || !parsed.userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSupabaseSession(session: SupabaseSession): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearSupabaseSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: {
    id?: string;
    email?: string;
  };
  error_description?: string;
  msg?: string;
  message?: string;
}

function extractErrorMessage(data: AuthResponse | null, fallback: string): string {
  return data?.error_description || data?.msg || data?.message || fallback;
}

export async function supabaseSignIn(
  supabaseUrl: string,
  anonKey: string,
  email: string,
  password: string
): Promise<SupabaseSession> {
  const base = normalizeBaseUrl(supabaseUrl);
  if (!base || !anonKey.trim()) {
    throw new Error('請先填入 Supabase Project URL 與 Publishable / Anon Key');
  }

  const resp = await fetch(`${base}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: anonKey.trim(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });

  const data = (await resp.json().catch(() => null)) as AuthResponse | null;
  if (!resp.ok || !data?.access_token || !data.user?.id) {
    throw new Error(extractErrorMessage(data, `Supabase 登入失敗 (${resp.status})`));
  }

  const session: SupabaseSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? '',
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    userId: data.user.id,
    email: data.user.email ?? email.trim(),
  };

  saveSupabaseSession(session);
  await updateSettings({
    supabaseUrl: base,
    supabaseAnonKey: anonKey.trim(),
    supabaseEmail: session.email,
  });
  return session;
}

export async function supabaseSignUp(
  supabaseUrl: string,
  anonKey: string,
  email: string,
  password: string
): Promise<{ session: SupabaseSession | null; needsEmailConfirmation: boolean }> {
  const base = normalizeBaseUrl(supabaseUrl);
  if (!base || !anonKey.trim()) {
    throw new Error('請先填入 Supabase Project URL 與 Publishable / Anon Key');
  }

  const resp = await fetch(`${base}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      apikey: anonKey.trim(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });

  const data = (await resp.json().catch(() => null)) as AuthResponse | null;
  if (!resp.ok) {
    throw new Error(extractErrorMessage(data, `Supabase 註冊失敗 (${resp.status})`));
  }

  if (data?.access_token && data.user?.id) {
    const session: SupabaseSession = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? '',
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
      userId: data.user.id,
      email: data.user.email ?? email.trim(),
    };
    saveSupabaseSession(session);
    await updateSettings({
      supabaseUrl: base,
      supabaseAnonKey: anonKey.trim(),
      supabaseEmail: session.email,
    });
    return { session, needsEmailConfirmation: false };
  }

  return { session: null, needsEmailConfirmation: true };
}

export async function supabaseSignOut(): Promise<void> {
  const settings = await getSettings();
  const session = getStoredSupabaseSession();
  clearSupabaseSession();
  await updateSettings({ supabaseEmail: '' });

  if (settings.supabaseUrl && settings.supabaseAnonKey && session?.accessToken) {
    const base = normalizeBaseUrl(settings.supabaseUrl);
    await fetch(`${base}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: settings.supabaseAnonKey.trim(),
        Authorization: `Bearer ${session.accessToken}`,
      },
    }).catch(() => {});
  }
}

async function ensureFreshSession(
  base: string,
  anonKey: string
): Promise<SupabaseSession> {
  const session = getStoredSupabaseSession();
  if (!session) {
    throw new Error('AUTH_REQUIRED');
  }

  // Still valid with 60s buffer
  if (session.expiresAt > Date.now() + 60_000) {
    return session;
  }

  if (!session.refreshToken) {
    clearSupabaseSession();
    throw new Error('AUTH_REQUIRED');
  }

  const resp = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });

  const data = (await resp.json().catch(() => null)) as AuthResponse | null;
  if (!resp.ok || !data?.access_token || !data.user?.id) {
    clearSupabaseSession();
    throw new Error('AUTH_REQUIRED');
  }

  const refreshed: SupabaseSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? session.refreshToken,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    userId: data.user.id,
    email: data.user.email ?? session.email,
  };
  saveSupabaseSession(refreshed);
  return refreshed;
}

export async function syncWithSupabase(): Promise<SupabaseSyncResult> {
  const settings = await getSettings();
  const base = normalizeBaseUrl(settings.supabaseUrl);
  const anonKey = settings.supabaseAnonKey.trim();

  if (!base || !anonKey) {
    throw new Error('請先設定 Supabase Project URL 與 Anon Key');
  }

  const session = await ensureFreshSession(base, anonKey);

  // 1. Fetch all remote rows belonging to this user (enforced by RLS)
  const getResp = await fetch(
    `${base}/rest/v1/${SUPABASE_TABLE}?select=id,type,title,url,domain,content_md,tags,status,due_at,created_at,updated_at,deleted`,
    {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${session.accessToken}`,
        Accept: 'application/json',
      },
    }
  );

  if (getResp.status === 401) {
    clearSupabaseSession();
    throw new Error('AUTH_REQUIRED');
  }

  if (!getResp.ok) {
    const errText = await getResp.text().catch(() => '');
    if (errText.includes('does not exist') || getResp.status === 404) {
      throw new Error('尚未建立 read_it_later_items 資料表，請先在 Supabase SQL Editor 執行教學 SQL');
    }
    throw new Error(`Supabase 讀取失敗 (${getResp.status}): ${errText.slice(0, 160)}`);
  }

  const remoteRaw = (await getResp.json()) as unknown[];
  const remoteItems = (Array.isArray(remoteRaw) ? remoteRaw : [])
    .map(sanitizeRemoteItem)
    .filter((item): item is DigestItem => item !== null);

  // 2. Merge with local IndexedDB items via Last-Write-Wins
  const localItems = await getAllItemsIncludingDeleted();
  const { merged, pulledCount, pushedCount } = mergeItemsLWW(localItems, remoteItems);

  // 3. Save merged items back to IndexedDB
  await replaceAllItems(merged);

  // 4. Batch upsert merged rows to Supabase (with user_id for RLS)
  if (merged.length > 0) {
    const rows = merged.map((item) => ({
      user_id: session.userId,
      ...toCloudRecord(item),
    }));

    const upsertResp = await fetch(
      `${base}/rest/v1/${SUPABASE_TABLE}?on_conflict=user_id,id`,
      {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(rows),
      }
    );

    if (!upsertResp.ok) {
      const errText = await upsertResp.text().catch(() => '');
      throw new Error(`Supabase 寫入失敗 (${upsertResp.status}): ${errText.slice(0, 160)}`);
    }
  }

  const syncedAt = Date.now();
  await updateSettings({
    supabaseEmail: session.email,
    lastSyncedAt: syncedAt,
  });

  return {
    mergedCount: merged.length,
    pulledCount,
    pushedCount,
    email: session.email,
    syncedAt,
  };
}
