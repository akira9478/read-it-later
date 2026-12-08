import type { DigestItem, SortMode } from '../types';

export const DAY_MS = 86_400_000;

export type ExpiryState = 'permanent' | 'fresh' | 'warning' | 'today' | 'overdue';

export interface ExpiryBadgeInfo {
  state: ExpiryState;
  label: string;
  isOverdue: boolean;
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
      daysLeft: null,
      daysOverdue: 0,
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    };
  }

  const diff = dueAt - now;

  if (diff < 0) {
    const daysOverdue = Math.max(1, Math.ceil(Math.abs(diff) / DAY_MS));
    return {
      state: 'overdue',
      label: `⚠️ 逾期 ${daysOverdue} 天`,
      isOverdue: true,
      daysLeft: -daysOverdue,
      daysOverdue,
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 font-medium',
    };
  }

  if (diff <= DAY_MS) {
    return {
      state: 'today',
      label: '🔥 今天到期',
      isOverdue: false,
      daysLeft: 0,
      daysOverdue: 0,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 font-medium',
    };
  }

  const daysLeft = Math.ceil(diff / DAY_MS);

  if (daysLeft <= 3) {
    return {
      state: 'warning',
      label: `⏳ 剩 ${daysLeft} 天`,
      isOverdue: false,
      daysLeft,
      daysOverdue: 0,
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 font-medium',
    };
  }

  return {
    state: 'fresh',
    label: `⏳ 剩 ${daysLeft} 天`,
    isOverdue: false,
    daysLeft,
    daysOverdue: 0,
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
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

    const aOverdue = isItemOverdue(a, now);
    const bOverdue = isItemOverdue(b, now);

    if (mode === 'urgency') {
      // 緊迫度優先：快到期 / 已逾期置頂；常駐 (due_at === 0) 排在有期限之後
      const aKey = a.due_at === 0 ? Number.MAX_SAFE_INTEGER : a.due_at;
      const bKey = b.due_at === 0 ? Number.MAX_SAFE_INTEGER : b.due_at;
      if (aKey !== bKey) return aKey - bKey;
      return b.created_at - a.created_at;
    }

    // 新鮮度優先：保鮮期內 & 常駐依最新建立置頂，已逾期沉底
    if (aOverdue !== bOverdue) {
      return aOverdue ? 1 : -1;
    }
    return b.created_at - a.created_at;
  });
}
