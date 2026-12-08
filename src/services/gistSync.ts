import {
  getAllItemsIncludingDeleted,
  getSettings,
  replaceAllItems,
  updateSettings,
} from '../db/database';
import type { DigestItem } from '../types';
import {
  mergeItemsLWW,
  sanitizeRemoteItem,
  toCloudRecord,
  type CloudItemRecord,
} from './syncMerge';

export const GIST_FILENAME = 'read-it-later-db.json';
export const GIST_DESCRIPTION = 'Read-it-later Private Sync DB';
export const GITHUB_CREATE_TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=gist&description=Read-it-later+Sync';

const GITHUB_API_BASE = 'https://api.github.com';

interface GistFile {
  filename?: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

interface GistResponse {
  id: string;
  html_url: string;
  description?: string;
  files?: Record<string, GistFile>;
}

interface GistPayload {
  version: 1;
  updatedAt: number;
  items: CloudItemRecord[];
}

export interface GistSyncResult {
  mergedCount: number;
  pulledCount: number;
  pushedCount: number;
  gistId: string;
  gistUrl: string;
  username: string;
  syncedAt: number;
}

async function githubFetch<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith('http') ? path : `${GITHUB_API_BASE}${path}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 401) {
    throw new Error('AUTH_INVALID');
  }
  if (response.status === 403) {
    throw new Error('權限不足：請確認您的 GitHub Token 已勾選「gist」權限');
  }
  if (response.status === 404) {
    throw new Error('NOT_FOUND');
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`GitHub API 錯誤 (${response.status}): ${detail.slice(0, 160)}`);
  }

  return (await response.json()) as T;
}

export function serializeForGist(items: DigestItem[]): string {
  const payload: GistPayload = {
    version: 1,
    updatedAt: Date.now(),
    items: items.map(toCloudRecord),
  };
  return JSON.stringify(payload, null, 2);
}

async function fetchGitHubUsername(token: string): Promise<string> {
  try {
    const user = await githubFetch<{ login?: string }>('/user', token);
    return user.login ?? '';
  } catch (err) {
    if (err instanceof Error && err.message === 'AUTH_INVALID') throw err;
    return '';
  }
}

async function findExistingGist(token: string): Promise<GistResponse | null> {
  const gists = await githubFetch<GistResponse[]>('/gists?per_page=100', token);
  const matched = gists.find((g) => Boolean(g.files && g.files[GIST_FILENAME]));
  if (!matched) return null;
  return githubFetch<GistResponse>(`/gists/${matched.id}`, token);
}

async function createSecretGist(token: string, initialItems: DigestItem[]): Promise<GistResponse> {
  return githubFetch<GistResponse>('/gists', token, {
    method: 'POST',
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: serializeForGist(initialItems),
        },
      },
    }),
  });
}

async function readItemsFromGist(gist: GistResponse): Promise<DigestItem[]> {
  const file = gist.files?.[GIST_FILENAME];
  if (!file) return [];

  let rawText = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const resp = await fetch(file.raw_url);
    if (resp.ok) {
      rawText = await resp.text();
    }
  }

  if (!rawText.trim()) return [];

  try {
    const parsed = JSON.parse(rawText) as { items?: unknown[] } | unknown[];
    const list = Array.isArray(parsed) ? parsed : (parsed.items ?? []);
    return list
      .map(sanitizeRemoteItem)
      .filter((item): item is DigestItem => item !== null);
  } catch {
    return [];
  }
}

export async function syncWithGitHubGist(explicitToken?: string): Promise<GistSyncResult> {
  const settings = await getSettings();
  const token = (explicitToken ?? settings.githubToken).trim();
  if (!token) {
    throw new Error('請先填入您的 GitHub Token');
  }

  const username = settings.githubUsername || (await fetchGitHubUsername(token));
  const localItems = await getAllItemsIncludingDeleted();

  let targetGist: GistResponse | null = null;
  let justCreated = false;

  if (settings.gistId) {
    try {
      targetGist = await githubFetch<GistResponse>(`/gists/${settings.gistId}`, token);
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_INVALID') throw err;
      targetGist = null;
    }
  }

  if (!targetGist) {
    targetGist = await findExistingGist(token);
  }

  if (!targetGist) {
    targetGist = await createSecretGist(token, localItems);
    justCreated = true;
  }

  const remoteItems = justCreated ? [] : await readItemsFromGist(targetGist);
  const { merged, pulledCount, pushedCount } = mergeItemsLWW(localItems, remoteItems);

  await replaceAllItems(merged);

  if (!justCreated) {
    await githubFetch<GistResponse>(`/gists/${targetGist.id}`, token, {
      method: 'PATCH',
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        files: {
          [GIST_FILENAME]: {
            content: serializeForGist(merged),
          },
        },
      }),
    });
  }

  const syncedAt = Date.now();
  await updateSettings({
    githubToken: token,
    githubUsername: username,
    gistId: targetGist.id,
    gistUrl: targetGist.html_url,
    lastSyncedAt: syncedAt,
  });

  return {
    mergedCount: merged.length,
    pulledCount,
    pushedCount: justCreated ? localItems.length : pushedCount,
    gistId: targetGist.id,
    gistUrl: targetGist.html_url,
    username,
    syncedAt,
  };
}
