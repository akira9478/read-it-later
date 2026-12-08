import type { DigestItem, ItemStatus, ItemType } from '../types';

export interface CloudItemRecord {
  id: string;
  type: ItemType;
  title: string;
  url: string;
  domain: string;
  content_md: string;
  tags: string[];
  status: ItemStatus;
  due_at: number;
  created_at: number;
  updated_at: number;
  deleted: boolean;
}

export function normalizeItemType(value: unknown): ItemType {
  if (
    value === 'youtube' ||
    value === 'instagram' ||
    value === 'facebook' ||
    value === 'article' ||
    value === 'note'
  ) {
    return value;
  }
  return 'article';
}

export function normalizeItemStatus(value: unknown): ItemStatus {
  return value === 'done' ? 'done' : 'inbox';
}

export function sanitizeRemoteItem(raw: unknown): DigestItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = String(obj.id ?? '').trim();
  if (!id) return null;

  const createdAt = Number(obj.created_at) || Date.now();
  const updatedAt = Number(obj.updated_at) || createdAt;
  const tags = Array.isArray(obj.tags)
    ? obj.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof obj.tags === 'string' && obj.tags.trim()
      ? obj.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

  return {
    id,
    type: normalizeItemType(obj.type),
    title: String(obj.title ?? ''),
    url: String(obj.url ?? ''),
    domain: String(obj.domain ?? ''),
    content_md: String(obj.content_md ?? ''),
    tags,
    status: normalizeItemStatus(obj.status),
    due_at: Number(obj.due_at) || 0,
    created_at: createdAt,
    updated_at: updatedAt,
    deleted: Boolean(obj.deleted),
    sync_state: 'synced',
  };
}

export function toCloudRecord(item: DigestItem): CloudItemRecord {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    url: item.url,
    domain: item.domain,
    content_md: item.content_md,
    tags: item.tags,
    status: item.status,
    due_at: item.due_at,
    created_at: item.created_at,
    updated_at: item.updated_at,
    deleted: item.deleted,
  };
}

export function mergeItemsLWW(
  localItems: DigestItem[],
  remoteItems: DigestItem[]
): { merged: DigestItem[]; pulledCount: number; pushedCount: number } {
  const localMap = new Map<string, DigestItem>();
  for (const item of localItems) localMap.set(item.id, item);

  const remoteMap = new Map<string, DigestItem>();
  for (const item of remoteItems) remoteMap.set(item.id, item);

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

  merged.sort((a, b) => b.created_at - a.created_at);
  return { merged, pulledCount, pushedCount };
}
