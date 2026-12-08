import {
  Bookmark,
  CheckCircle2,
  Cloud,
  CloudOff,
  FileUp,
  Film,
  Globe,
  Hash,
  Instagram,
  Layers,
  ListFilter,
  RefreshCw,
  Settings,
  StickyNote,
  X,
  Youtube,
} from 'lucide-react';
import type { ListView, TypeFilter } from '../types';

export interface TagCount {
  tag: string;
  count: number;
}

interface SidebarProps {
  openMobile: boolean;
  onCloseMobile: () => void;
  listView: ListView;
  onSelectListView: (view: ListView) => void;
  typeFilter: TypeFilter;
  onSelectTypeFilter: (type: TypeFilter) => void;
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
  counts: {
    active: number;
    done: number;
    youtube: number;
    instagram: number;
    facebook: number;
    article: number;
    note: number;
  };
  tags: TagCount[];
  isSyncConnected: boolean;
  syncStatusLabel: string;
  isSyncing: boolean;
  dirtyCount: number;
  onSyncNow: () => void;
  onOpenBatchImport: () => void;
  onOpenCloudSync: () => void;
  onOpenSettings: () => void;
}

export function Sidebar({
  openMobile,
  onCloseMobile,
  listView,
  onSelectListView,
  typeFilter,
  onSelectTypeFilter,
  selectedTag,
  onSelectTag,
  counts,
  tags,
  isSyncConnected,
  syncStatusLabel,
  isSyncing,
  dirtyCount,
  onSyncNow,
  onOpenBatchImport,
  onOpenCloudSync,
  onOpenSettings,
}: SidebarProps) {
  const handleSelectView = (view: ListView) => {
    onSelectListView(view);
    onCloseMobile();
  };

  const handleSelectType = (type: TypeFilter) => {
    onSelectTypeFilter(type);
    onCloseMobile();
  };

  const handleSelectTag = (tag: string) => {
    onSelectTag(selectedTag === tag ? null : tag);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
      {/* Brand Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--cta-bg)] text-[var(--cta-text)]">
            <Bookmark className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Read-it-later
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="關閉側邊欄"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Navigation Sections */}
      <nav
        aria-label="主導覽"
        className="overscroll-contain flex-1 space-y-6 overflow-y-auto px-3 py-4"
      >
        {/* Views */}
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
            列表
          </p>
          <button
            type="button"
            onClick={() => handleSelectView('active')}
            aria-current={listView === 'active' ? 'page' : undefined}
            className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-[13px] font-medium transition-colors ${
              listView === 'active'
                ? 'bg-[var(--bg-selected)] text-[var(--accent)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
              全部列表
            </span>
            <span className="tabular-nums text-xs opacity-80">{counts.active}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectView('done')}
            aria-current={listView === 'done' ? 'page' : undefined}
            className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-[13px] font-medium transition-colors ${
              listView === 'done'
                ? 'bg-[var(--bg-selected)] text-[var(--accent)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              已完成
            </span>
            <span className="tabular-nums text-xs opacity-80">{counts.done}</span>
          </button>
        </div>

        {/* Content Types */}
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
            類型篩選
          </p>
          {[
            { id: 'all' as TypeFilter, label: '全部類型', icon: ListFilter, count: null },
            { id: 'youtube' as TypeFilter, label: 'YouTube', icon: Youtube, count: counts.youtube },
            { id: 'instagram' as TypeFilter, label: 'Instagram', icon: Instagram, count: counts.instagram },
            { id: 'facebook' as TypeFilter, label: 'FB Reels', icon: Film, count: counts.facebook },
            { id: 'article' as TypeFilter, label: '網頁文章', icon: Globe, count: counts.article },
            { id: 'note' as TypeFilter, label: '純筆記', icon: StickyNote, count: counts.note },
          ].map((entry) => {
            const Icon = entry.icon;
            const active = typeFilter === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => handleSelectType(entry.id)}
                aria-pressed={active}
                className={`flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[13px] transition-colors ${
                  active
                    ? 'bg-[var(--bg-active)] font-medium text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                  {entry.label}
                </span>
                {entry.count !== null && (
                  <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                    {entry.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Labels */}
        <div className="space-y-0.5">
          <div className="flex items-center justify-between px-2.5 pb-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
              標籤
            </p>
            {selectedTag && (
              <button
                type="button"
                onClick={() => onSelectTag(null)}
                className="text-[11px] text-[var(--accent)] hover:underline"
              >
                清除
              </button>
            )}
          </div>
          {tags.length === 0 ? (
            <p className="px-2.5 text-xs text-[var(--text-faint)]">尚無標籤</p>
          ) : (
            tags.map(({ tag, count }) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleSelectTag(tag)}
                  aria-pressed={active}
                  className={`flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[13px] transition-colors ${
                    active
                      ? 'bg-[var(--bg-selected)] font-medium text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Hash className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                    <span className="truncate">{tag}</span>
                  </span>
                  <span className="tabular-nums text-[11px] text-[var(--text-muted)]">{count}</span>
                </button>
              );
            })
          )}
        </div>
      </nav>

      {/* Bottom Utilities: Batch Import, Cloud Sync & System Settings */}
      <div className="shrink-0 space-y-1 border-t border-[var(--border-hairline)] p-3">
        <button
          type="button"
          onClick={() => {
            onOpenBatchImport();
            onCloseMobile();
          }}
          className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <FileUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>批次匯入（FB 珍藏 / 書籤）</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              onOpenCloudSync();
              onCloseMobile();
            }}
            className="flex h-8 min-w-0 flex-1 items-center justify-between rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              {isSyncConnected ? (
                <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" aria-hidden="true" />
              )}
              <span className="truncate">
                {isSyncing ? '同步中…' : syncStatusLabel}
              </span>
            </span>
            {dirtyCount > 0 && isSyncConnected && !isSyncing && (
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-[var(--warning)]"
                title={`尚有 ${dirtyCount} 筆變更待同步`}
              />
            )}
          </button>

          {isSyncConnected && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              aria-label="立即雙向同步"
              title="立即雙向同步"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>系統設定</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-[var(--border-hairline)] lg:block">
        {navContent}
      </aside>

      {openMobile && (
        <div
          className="fixed inset-0 z-40 flex bg-black/50 backdrop-blur-[2px] lg:hidden"
          onClick={onCloseMobile}
        >
          <aside
            className="h-full w-72 max-w-[82vw] border-r border-[var(--border-hairline)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
