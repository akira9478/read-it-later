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
const PKCE_VERIFIER_KEY = 'read_it_later_supabase_pkce_verifier_v1';

export type SupabaseOAuthProvider = 'github' | 'google';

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
    user_metadata?: {
      user_name?: string;
      preferred_username?: string;
      full_name?: string;
    };
  };
  error_description?: string;
  msg?: string;
  message?: string;
}

function extractErrorMessage(data: AuthResponse | null, fallback: string): string {
  return data?.error_description || data?.msg || data?.message || fallback;
}

function resolveUserDisplayName(user?: AuthResponse['user'], fallback = ''): string {
  return (
    user?.email ||
    user?.user_metadata?.user_name ||
    user?.user_metadata?.preferred_username ||
    user?.user_metadata?.full_name ||
    fallback
  );
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const verifier = base64UrlEncode(randomBytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(digest));
  return { verifier, challenge };
}

/**
 * Redirects user to Supabase OAuth (GitHub or Google) using PKCE flow.
 */
export async function startSupabaseOAuth(
  supabaseUrl: string,
  anonKey: string,
  provider: SupabaseOAuthProvider
): Promise<void> {
  const base = normalizeBaseUrl(supabaseUrl);
  if (!base || !anonKey.trim()) {
    throw new Error('請先填入 Supabase Project URL 與 Publishable / Anon Key');
  }

  // Persist URL & Key and mark supabase as active provider before leaving the page
  await updateSettings({
    syncProvider: 'supabase',
    supabaseUrl: base,
    supabaseAnonKey: anonKey.trim(),
  });

  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { verifier, challenge } = await createPkcePair();
  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);

  const authUrl = new URL(`${base}/auth/v1/authorize`);
  authUrl.searchParams.set('provider', provider);
  authUrl.searchParams.set('redirect_to', redirectTo);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  window.location.assign(authUrl.toString());
}

/**
 * Sends a passwordless Magic Link to the user's email.
 */
export async function sendSupabaseMagicLink(
  supabaseUrl: string,
  anonKey: string,
  email: string
): Promise<void> {
  const base = normalizeBaseUrl(supabaseUrl);
  if (!base || !anonKey.trim()) {
    throw new Error('請先填入 Supabase Project URL 與 Publishable / Anon Key');
  }
  if (!email.trim()) {
    throw new Error('請輸入 Email 信箱');
  }

  await updateSettings({
    syncProvider: 'supabase',
    supabaseUrl: base,
    supabaseAnonKey: anonKey.trim(),
  });

  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const resp = await fetch(
    `${base}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`,
    {
      method: 'POST',
      headers: {
        apikey: anonKey.trim(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: email.trim(),
        create_user: true,
      }),
    }
  );

  if (!resp.ok) {
    const data = (await resp.json().catch(() => null)) as AuthResponse | null;
    throw new Error(extractErrorMessage(data, `寄送登入連結失敗 (${resp.status})`));
  }
}

/**
 * Handles OAuth PKCE (?code=...) or Implicit (#access_token=...) callback on page load.
 * Returns the authenticated session if a callback was present, or null otherwise.
 */
export async function handleSupabaseAuthCallback(): Promise<{
  session: SupabaseSession | null;
  error?: string;
}> {
  const searchParams = new URLSearchParams(window.location.search);
  const hashStr = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashStr);

  const oauthError =
    searchParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error_description') ||
    hashParams.get('error');

  const authCode = searchParams.get('code');
  const hashAccessToken = hashParams.get('access_token');

  if (!oauthError && !authCode && !hashAccessToken) {
    return { session: null };
  }

  // Clean auth params from address bar immediately
  const cleanSearch = new URLSearchParams(window.location.search);
  cleanSearch.delete('code');
  cleanSearch.delete('error');
  cleanSearch.delete('error_code');
  cleanSearch.delete('error_description');
  const qs = cleanSearch.toString();
  const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
  window.history.replaceState({}, '', cleanUrl);

  if (oauthError) {
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);
    return { session: null, error: oauthError };
  }

  const settings = await getSettings();
  const base = normalizeBaseUrl(settings.supabaseUrl);
  const anonKey = settings.supabaseAnonKey.trim();

  if (!base || !anonKey) {
    return { session: null, error: '找不到 Supabase 設定，請重新設定 Project URL 與 Anon Key' };
  }

  // Case 1: PKCE Authorization Code exchange
  if (authCode) {
    const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY) ?? '';
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);
    if (!verifier) {
      return { session: null, error: 'OAuth 驗證狀態已遺失，請再點一次登入按鈕' };
    }

    const resp = await fetch(`${base}/auth/v1/token?grant_type=pkce`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        auth_code: authCode,
        code_verifier: verifier,
      }),
    });

    const data = (await resp.json().catch(() => null)) as AuthResponse | null;
    if (!resp.ok || !data?.access_token || !data.user?.id) {
      return {
        session: null,
        error: extractErrorMessage(data, `Supabase OAuth 驗證失敗 (${resp.status})`),
      };
    }

    const displayName = resolveUserDisplayName(data.user);
    const session: SupabaseSession = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? '',
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
      userId: data.user.id,
      email: displayName,
    };

    saveSupabaseSession(session);
    await updateSettings({ syncProvider: 'supabase', supabaseEmail: displayName });
    return { session };
  }

  // Case 2: Implicit flow hash (#access_token=... — e.g. Magic Link or implicit OAuth)
  if (hashAccessToken) {
    const refreshToken = hashParams.get('refresh_token') ?? '';
    const expiresIn = Number(hashParams.get('expires_in')) || 3600;

    const userResp = await fetch(`${base}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${hashAccessToken}`,
      },
    });

    const userData = (await userResp.json().catch(() => null)) as AuthResponse['user'] | null;
    if (!userResp.ok || !userData?.id) {
      return { session: null, error: '無法取得 Supabase 使用者資訊' };
    }

    const displayName = resolveUserDisplayName(userData);
    const session: SupabaseSession = {
      accessToken: hashAccessToken,
      refreshToken,
      expiresAt: Date.now() + expiresIn * 1000,
      userId: userData.id,
      email: displayName,
    };

    saveSupabaseSession(session);
    await updateSettings({ syncProvider: 'supabase', supabaseEmail: displayName });
    return { session };
  }

  return { session: null };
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

async function ensureFreshSession(base: string, anonKey: string): Promise<SupabaseSession> {
  const session = getStoredSupabaseSession();
  if (!session) {
    throw new Error('AUTH_REQUIRED');
  }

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
    email: resolveUserDisplayName(data.user, session.email),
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
      throw new Error('尚未建立 read_it_later_items 資料表，請先在 Supabase SQL Editor 執行建表 SQL');
    }
    throw new Error(`Supabase 讀取失敗 (${getResp.status}): ${errText.slice(0, 160)}`);
  }

  const remoteRaw = (await getResp.json()) as unknown[];
  const remoteItems = (Array.isArray(remoteRaw) ? remoteRaw : [])
    .map(sanitizeRemoteItem)
    .filter((item): item is DigestItem => item !== null);

  const localItems = await getAllItemsIncludingDeleted();
  const { merged, pulledCount, pushedCount } = mergeItemsLWW(localItems, remoteItems);

  await replaceAllItems(merged);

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
