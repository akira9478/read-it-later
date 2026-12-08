import type { DigestItem, SortMode } from '../types';

export const DAY_MS = 86_400_000;

export type ExpiryState = 'permanent' | 'fresh' | 'warning' | 'today' | 'overdue';

export interface ExpiryBadgeInfo {
  state: ExpiryState;
  label: string;
  isOverdue: boolean;
  isUrgent: boolean;
  daysLeft: number | null;
  daysOverdue: number;
  badgeClass: string;
}

export function getExpiryInfo(dueAt: number, now = Date.now()): ExpiryBadgeInfo {
  if (!dueAt || dueAt === 0) {
    return {
      state: 'permanent',
      label: '📌 常駐',
      isOverdue: false,
      isUrgent: false,
      daysLeft: null,
      daysOverdue: 0,
      badgeClass:
        'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
    };
  }

  const diff = dueAt - now;

  if (diff < 0) {
    const daysOverdue = Math.max(1, Math.ceil(Math.abs(diff) / DAY_MS));
    return {
      state: 'overdue',
      label: `⚠️ 逾期 ${daysOverdue} 天`,
      isOverdue: true,
      isUrgent: true,
      daysLeft: -daysOverdue,
      daysOverdue,
      badgeClass:
        'border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] font-semibold',
    };
  }

  if (diff <= DAY_MS) {
    return {
      state: 'today',
      label: '🔥 今天到期',
      isOverdue: false,
      isUrgent: true,
      daysLeft: 0,
      daysOverdue: 0,
      badgeClass:
        'border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] font-semibold',
    };
  }

  const daysLeft = Math.ceil(diff / DAY_MS);

  if (daysLeft <= 3) {
    return {
      state: 'warning',
      label: `⏳ 剩 ${daysLeft} 天`,
      isOverdue: false,
      isUrgent: false,
      daysLeft,
      daysOverdue: 0,
      badgeClass:
        'border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)] font-medium',
    };
  }

  return {
    state: 'fresh',
    label: `⏳ 剩 ${daysLeft} 天`,
    isOverdue: false,
    isUrgent: false,
    daysLeft,
    daysOverdue: 0,
    badgeClass:
      'border-[var(--border-hairline)] bg-transparent text-[var(--text-muted)]',
  };
}

export function isItemOverdue(item: DigestItem, now = Date.now()): boolean {
  return item.due_at > 0 && now > item.due_at;
}

export function sortDigestItems(
  items: DigestItem[],
  mode: SortMode,
  now = Date.now()
): DigestItem[] {
  return [...items].sort((a, b) => {
    if (a.status === 'done' && b.status === 'done') {
      return b.updated_at - a.updated_at;
    }

    if (mode === 'newest') {
      return b.created_at - a.created_at;
    }

    const aOverdue = isItemOverdue(a, now);
    const bOverdue = isItemOverdue(b, now);

    if (mode === 'urgency') {
      const aKey = a.due_at === 0 ? Number.MAX_SAFE_INTEGER : a.due_at;
      const bKey = b.due_at === 0 ? Number.MAX_SAFE_INTEGER : b.due_at;
      if (aKey !== bKey) return aKey - bKey;
      return b.created_at - a.created_at;
    }

    // freshness: non-overdue newest first, overdue sunk to bottom
    if (aOverdue !== bOverdue) {
      return aOverdue ? 1 : -1;
    }
    return b.created_at - a.created_at;
  });
}
