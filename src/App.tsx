import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ClipboardPaste,
  Cloud,
  CloudOff,
  FilePlus2,
  Inbox,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { DigestRow } from './components/DigestRow';
import { QuickAddModal } from './components/QuickAddModal';
import { SettingsModal } from './components/SettingsModal';
import { ToastContainer } from './components/ToastContainer';
import {
  createItem,
  createUuid,
  DEFAULT_SETTINGS,
  findDuplicateByUrl,
  getActiveItems,
  getAllItemsIncludingDeleted,
  getSettings,
  patchItem,
  replaceAllItems,
  restoreItem,
  softDeleteItem,
  updateSettings,
} from './db/database';
import {
  clearAccessToken,
  getValidAccessToken,
  requestGoogleAccessToken,
  syncWithGoogleSheet,
} from './services/googleSync';
import type {
  AppSettings,
  DigestItem,
  SortMode,
  StatusFilter,
  ToastMessage,
  TypeFilter,
} from './types';
import { DAY_MS, isItemOverdue, sortDigestItems } from './utils/expiry';
import { fetchYouTubeOEmbedTitle, parseQuickAddInput } from './utils/urlParser';

const TYPE_FILTER_OPTIONS: Array<{ value: TypeFilter; label: string }> = [
  { value: 'all', label: '全部類型' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'instagram', label: 'IG' },
  { value: 'article', label: '文章' },
  { value: 'note', label: '筆記' },
];

export function App() {
  const [items, setItems] = useState<DigestItem[]>([]);
  const [allCountIncludingDeletedDirty, setDirtyCount] = useState(0);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all_inbox');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('urgency');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [isGoogleSignedIn, setIsGoogleSignedIn] = useState<boolean>(
    () => Boolean(getValidAccessToken())
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [now, setNow] = useState(() => Date.now());

  const handledUrlAddRef = useRef(false);
  const highlightTimerRef = useRef<number | null>(null);

  const notify = useCallback(
    (
      text: string,
      tone: ToastMessage['tone'] = 'info',
      action?: { label: string; onClick: () => void }
    ) => {
      const id = createUuid();
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          text,
          tone,
          actionLabel: action?.label,
          onAction: action?.onClick,
        },
      ]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshFromDb = useCallback(async () => {
    const [active, allRaw, loadedSettings] = await Promise.all([
      getActiveItems(),
      getAllItemsIncludingDeleted(),
      getSettings(),
    ]);
    setItems(active);
    setDirtyCount(allRaw.filter((i) => i.sync_state === 'dirty').length);
    setSettings(loadedSettings);
  }, []);

  const triggerHighlight = useCallback((id: string) => {
    setHighlightedId(id);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId(null);
    }, 3200);

    requestAnimationFrame(() => {
      const el = document.getElementById(`digest-item-${id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, []);

  const handleQuickAdd = useCallback(
    async (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) return;

      const timestamp = Date.now();
      const parsed = parseQuickAddInput(trimmed, timestamp);

      if (parsed.url) {
        const duplicate = await findDuplicateByUrl(parsed.url);
        if (duplicate) {
          setStatusFilter(duplicate.status === 'done' ? 'done' : 'all_inbox');
          setTypeFilter('all');
          setSearchQuery('');
          triggerHighlight(duplicate.id);
          notify('此網址已在清單中，已高亮定位現有項目', 'warning');
          return;
        }
      }

      const currentSettings = await getSettings();
      const expiryDays = currentSettings.defaultExpiryDays;
      const dueAt = expiryDays > 0 ? timestamp + expiryDays * DAY_MS : 0;

      const newItem: DigestItem = {
        id: createUuid(),
        type: parsed.type,
        title: parsed.title,
        url: parsed.url,
        domain: parsed.domain,
        content_md: parsed.content_md,
        tags: [],
        status: 'inbox',
        due_at: dueAt,
        created_at: timestamp,
        updated_at: timestamp,
        deleted: false,
        sync_state: 'dirty',
      };

      await createItem(newItem);
      await refreshFromDb();

      setStatusFilter('all_inbox');
      setTypeFilter('all');
      setSearchQuery('');
      triggerHighlight(newItem.id);

      const typeLabel =
        newItem.type === 'youtube'
          ? 'YouTube 影片'
          : newItem.type === 'instagram'
            ? 'Instagram 內容'
            : newItem.type === 'article'
              ? '網頁文章'
              : '純筆記';

      notify(
        newItem.type === 'youtube'
          ? `已入庫 ${typeLabel}，正在背景補抓真實片名…`
          : `已入庫 ${typeLabel}（${expiryDays > 0 ? `保鮮期 ${expiryDays} 天` : '常駐'}）`,
        'success'
      );

      // Background YouTube oEmbed title fetch (no API key required)
      if (parsed.needsYoutubeOEmbed && newItem.url) {
        void fetchYouTubeOEmbedTitle(newItem.url).then(async (realTitle) => {
          if (!realTitle) return;
          await patchItem(newItem.id, { title: realTitle });
          await refreshFromDb();
        });
      }
    },
    [notify, refreshFromDb, triggerHighlight]
  );

  const runGoogleSync = useCallback(
    async (token: string, silent = false) => {
      setIsSyncing(true);
      try {
        const result = await syncWithGoogleSheet(token);
        await refreshFromDb();
        setIsGoogleSignedIn(true);
        if (!silent) {
          notify(
            `Google 試算表同步完成（共 ${result.mergedCount} 筆，拉取 ${result.pulledCount}、推送 ${result.pushedCount}）`,
            'success'
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '同步失敗';
        if (message === 'AUTH_EXPIRED') {
          setIsGoogleSignedIn(false);
          if (!silent) {
            notify('Google 授權已過期，請重新登入以同步試算表', 'warning');
          }
        } else if (!silent) {
          notify(`同步失敗：${message}`, 'error');
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [notify, refreshFromDb]
  );

  // Initial load, URL ?add= intake, and auto-sync if token is valid
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      await refreshFromDb();
      if (!active) return;
      setIsLoaded(true);

      // Handle /?add={encoded_url} (also supports ?url= / ?text= for Share Target)
      if (!handledUrlAddRef.current) {
        handledUrlAddRef.current = true;
        const params = new URLSearchParams(window.location.search);
        const addPayload =
          params.get('add') || params.get('url') || params.get('text') || '';

        if (addPayload.trim()) {
          params.delete('add');
          params.delete('url');
          params.delete('text');
          params.delete('title');
          const nextSearch = params.toString();
          const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
          window.history.replaceState({}, '', cleanUrl);
          await handleQuickAdd(addPayload);
        }
      }

      // Auto-sync on page load when a valid OAuth token exists
      const token = getValidAccessToken();
      if (token) {
        setIsGoogleSignedIn(true);
        await runGoogleSync(token, true);
      }
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, [handleQuickAdd, refreshFromDb, runGoogleSync]);

  // Keep expiry countdown fresh every minute
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Desktop global Ctrl+V / Cmd+V listener (when focus is not in an editable element)
  useEffect(() => {
    const onGlobalPaste = (event: ClipboardEvent) => {
      if (quickAddOpen || settingsOpen) return;

      const target = event.target as HTMLElement | null;
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditable = (el: HTMLElement | null) =>
        Boolean(
          el &&
            (el.tagName === 'INPUT' ||
              el.tagName === 'TEXTAREA' ||
              el.tagName === 'SELECT' ||
              el.isContentEditable)
        );

      if (isEditable(target) || isEditable(activeEl)) {
        return;
      }

      const pastedText = event.clipboardData?.getData('text') ?? '';
      if (!pastedText.trim()) return;

      event.preventDefault();
      void handleQuickAdd(pastedText);
    };

    window.addEventListener('paste', onGlobalPaste);
    return () => window.removeEventListener('paste', onGlobalPaste);
  }, [handleQuickAdd, quickAddOpen, settingsOpen]);

  const handlePasteButtonClick = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const clipText = (await navigator.clipboard.readText()).trim();
        if (clipText) {
          await handleQuickAdd(clipText);
          return;
        }
      }
    } catch {
      // Permission denied or blocked — gracefully open minimal input modal
    }
    setQuickAddOpen(true);
  };

  const handleGoogleConnectAndSync = async () => {
    const currentSettings = await getSettings();
    if (!currentSettings.googleClientId.trim()) {
      setSettingsOpen(true);
      notify('請先在設定中填入您的 Google OAuth Client ID', 'info');
      return;
    }

    try {
      setIsSyncing(true);
      const token = await requestGoogleAccessToken(
        currentSettings.googleClientId,
        currentSettings.spreadsheetId ? '' : 'consent'
      );
      setIsGoogleSignedIn(true);
      await runGoogleSync(token, false);
    } catch (err) {
      setIsSyncing(false);
      const msg = err instanceof Error ? err.message : 'Google 授權失敗';
      notify(msg, 'error');
    }
  };

  const handleSyncButtonClick = async () => {
    const token = getValidAccessToken();
    if (token) {
      await runGoogleSync(token, false);
      return;
    }
    await handleGoogleConnectAndSync();
  };

  const handleGoogleDisconnect = () => {
    clearAccessToken();
    setIsGoogleSignedIn(false);
    notify('已中斷 Google 雲端連線，資料仍完整保留於本機', 'info');
  };

  const handleToggleStatus = async (item: DigestItem) => {
    const nextStatus = item.status === 'done' ? 'inbox' : 'done';
    await patchItem(item.id, { status: nextStatus });
    await refreshFromDb();
    notify(
      nextStatus === 'done' ? `已標記消化：${item.title}` : `已移回待看：${item.title}`,
      'success',
      {
        label: '復原',
        onClick: () => {
          void patchItem(item.id, { status: item.status }).then(refreshFromDb);
        },
      }
    );
  };

  const handleExtend7Days = async (item: DigestItem) => {
    const nextDue = Date.now() + 7 * DAY_MS;
    await patchItem(item.id, { due_at: nextDue });
    await refreshFromDb();
    notify('已延長 7 天保鮮期', 'success');
  };

  const handleTogglePermanent = async (item: DigestItem) => {
    const isCurrentlyPermanent = item.due_at === 0;
    const nextDue = isCurrentlyPermanent ? Date.now() + 7 * DAY_MS : 0;
    await patchItem(item.id, { due_at: nextDue });
    await refreshFromDb();
    notify(isCurrentlyPermanent ? '已取消常駐，恢復 7 天保鮮期' : '已設為常駐（永不逾期）', 'info');
  };

  const handleSetCustomDueAt = async (item: DigestItem, dueAt: number) => {
    await patchItem(item.id, { due_at: dueAt });
    await refreshFromDb();
    notify('已更新保鮮期限', 'success');
  };

  const handleDeleteItem = async (item: DigestItem) => {
    await softDeleteItem(item.id);
    if (expandedId === item.id) setExpandedId(null);
    await refreshFromDb();
    notify(`已移除：${item.title}`, 'info', {
      label: '復原',
      onClick: () => {
        void restoreItem(item.id).then(refreshFromDb);
      },
    });
  };

  const handleSaveSettings = async (patch: Partial<Omit<AppSettings, 'id'>>) => {
    const updated = await updateSettings(patch);
    setSettings(updated);
  };

  const handleExportJson = async () => {
    const allItems = await getAllItemsIncludingDeleted();
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      items: allItems,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `digest-inbox-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`已匯出 ${allItems.length} 筆資料備份`, 'success');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { items?: DigestItem[] } | DigestItem[];
      const incoming = Array.isArray(parsed) ? parsed : (parsed.items ?? []);
      if (!Array.isArray(incoming)) {
        notify('備份檔案格式不正確', 'error');
        return;
      }

      const existing = await getAllItemsIncludingDeleted();
      const map = new Map<string, DigestItem>();
      existing.forEach((i) => map.set(i.id, i));
      incoming.forEach((item) => {
        if (!item?.id) return;
        const prev = map.get(item.id);
        if (!prev || (item.updated_at ?? 0) > prev.updated_at) {
          map.set(item.id, { ...item, sync_state: 'dirty' });
        }
      });

      await replaceAllItems(Array.from(map.values()));
      await refreshFromDb();
      notify(`已匯入並合併 ${incoming.length} 筆備份資料`, 'success');
    } catch {
      notify('讀取備份檔案失敗，請確認是否為有效的 JSON', 'error');
    }
  };

  const handleSeedDemoItems = async () => {
    const t = Date.now();
    const demoItems: DigestItem[] = [
      {
        id: createUuid(),
        type: 'youtube',
        title: 'Local-First 軟體架構核心概念導覽',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        domain: 'youtube.com',
        content_md:
          '## 重點筆記\n- 採用 Local-first 架構，頁面開啟零延遲\n- [ ] 測試 IndexedDB 索引效能\n- [ ] 試著點擊上方按鈕呼叫 ChatGPT / Gemini / NotebookLM',
        tags: ['架構', '前端'],
        status: 'inbox',
        due_at: t + 2 * DAY_MS,
        created_at: t - 5 * DAY_MS,
        updated_at: t,
        deleted: false,
        sync_state: 'dirty',
      },
      {
        id: createUuid(),
        type: 'article',
        title: '如何建立低摩擦的資訊消化流程（Read-it-later 實戰）',
        url: 'https://web.dev/articles/indexeddb',
        domain: 'web.dev',
        content_md: '### 閱讀前問題\n1. 如何避免文章囤積成焦慮清單？\n2. 7 天保鮮期如何搭配常駐機制？',
        tags: ['生產力', 'IndexedDB'],
        status: 'inbox',
        due_at: t - 2 * DAY_MS,
        created_at: t - 9 * DAY_MS,
        updated_at: t - DAY_MS,
        deleted: false,
        sync_state: 'dirty',
      },
      {
        id: createUuid(),
        type: 'note',
        title: '本週資訊消化原則備忘',
        url: '',
        domain: '',
        content_md:
          '## 消化原則\n- 看到好內容先貼進來，不打斷當下工作流\n- 超過 7 天還沒點開的連結會自動變淡提醒，但不刪除\n- 真正值得長期留存的才按 **∞ 常駐**',
        tags: ['原則'],
        status: 'inbox',
        due_at: 0,
        created_at: t - DAY_MS,
        updated_at: t,
        deleted: false,
        sync_state: 'dirty',
      },
    ];

    for (const demo of demoItems) {
      await createItem(demo);
    }
    await refreshFromDb();
    setExpandedId(demoItems[0].id);
    notify('已載入 3 筆範例資料，點擊任一列即可展開消化面板', 'success');
  };

  // Real-time counts for the 4 status pills
  const counts = useMemo(() => {
    let allInbox = 0;
    let fresh = 0;
    let overdue = 0;
    let done = 0;

    for (const item of items) {
      if (item.status === 'done') {
        done++;
      } else {
        allInbox++;
        if (isItemOverdue(item, now)) {
          overdue++;
        } else {
          fresh++;
        }
      }
    }

    return { allInbox, fresh, overdue, done };
  }, [items, now]);

  const allKnownTags = useMemo(() => {
    const freq = new Map<string, number>();
    for (const item of items) {
      for (const tag of item.tags) {
        freq.set(tag, (freq.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([tag]) => tag);
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = items.filter((item) => {
      // Status filter
      if (statusFilter === 'all_inbox' && item.status !== 'inbox') return false;
      if (statusFilter === 'fresh' && (item.status !== 'inbox' || isItemOverdue(item, now))) {
        return false;
      }
      if (statusFilter === 'overdue' && (item.status !== 'inbox' || !isItemOverdue(item, now))) {
        return false;
      }
      if (statusFilter === 'done' && item.status !== 'done') return false;

      // Type filter
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;

      // Instant keyword search: title, domain, tags, content_md
      if (q) {
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchDomain = item.domain.toLowerCase().includes(q);
        const matchTags = item.tags.some((tag) => tag.toLowerCase().includes(q));
        const matchContent = item.content_md.toLowerCase().includes(q);
        if (!matchTitle && !matchDomain && !matchTags && !matchContent) {
          return false;
        }
      }

      return true;
    });

    return sortDigestItems(filtered, sortMode, now);
  }, [items, statusFilter, typeFilter, searchQuery, sortMode, now]);

  const statusTabs: Array<{ id: StatusFilter; label: string; count: number; accent?: string }> = [
    { id: 'all_inbox', label: '全部待看', count: counts.allInbox },
    { id: 'fresh', label: '保鮮期內', count: counts.fresh },
    { id: 'overdue', label: '已逾期', count: counts.overdue, accent: counts.overdue > 0 ? 'text-rose-600' : undefined },
    { id: 'done', label: '已消化', count: counts.done },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-900">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <Inbox className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 leading-tight">
                Digest Inbox
              </h1>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                資訊消化型簡表 · Local-first + Google Sheets
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Google Sync Button */}
            <button
              type="button"
              onClick={handleSyncButtonClick}
              disabled={isSyncing}
              title={
                isGoogleSignedIn
                  ? '立即與 Google 試算表雙向同步'
                  : '連線至您的 Google 試算表進行跨裝置同步'
              }
              className={`relative inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                isGoogleSignedIn
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {isSyncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : isGoogleSignedIn ? (
                <Cloud className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span className="hidden sm:inline">
                {isSyncing ? '同步中…' : isGoogleSignedIn ? '同步' : '雲端同步'}
              </span>
              {allCountIncludingDeletedDirty > 0 && isGoogleSignedIn && !isSyncing && (
                <span
                  className="inline-flex h-2 w-2 rounded-full bg-amber-500"
                  title={`尚有 ${allCountIncludingDeletedDirty} 筆本機變更待同步`}
                />
              )}
            </button>

            {/* Settings */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              title="系統設定與同步說明"
              aria-label="系統設定"
            >
              <Settings className="h-4 w-4" />
            </button>

            {/* Manual Note / Input button */}
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              title="手動輸入網址或純文字筆記"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              輸入 / 筆記
            </button>

            {/* Primary Quick Add Button */}
            <button
              type="button"
              onClick={handlePasteButtonClick}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98]"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              + 貼上網址
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 pt-5 sm:px-6">
        {/* Top Filter & Search Bar */}
        <section className="mb-5 space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs sm:p-4">
          {/* Row 1: Status Pills + Sort Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {statusTabs.map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                        active
                          ? 'bg-white/20 text-white'
                          : tab.accent
                            ? `bg-rose-100 ${tab.accent}`
                            : 'bg-white text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Sort Toggle */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <span className="hidden items-center gap-1 px-2 text-[11px] text-slate-400 md:inline-flex">
                <ArrowDownUp className="h-3 w-3" />
                排序
              </span>
              <button
                type="button"
                onClick={() => setSortMode('urgency')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  sortMode === 'urgency'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                緊迫度優先
              </button>
              <button
                type="button"
                onClick={() => setSortMode('freshness')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  sortMode === 'freshness'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                新鮮度優先
              </button>
            </div>
          </div>

          {/* Row 2: Type Filter + Instant Search */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-1">
              {TYPE_FILTER_OPTIONS.map((opt) => {
                const active = typeFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTypeFilter(opt.value)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="即時搜尋標題、網域、標籤或 Markdown 筆記…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 sm:text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  aria-label="清除搜尋"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Compact Digest List */}
        {!isLoaded ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-400">
            載入本機 IndexedDB 資料中…
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Inbox className="h-6 w-6" />
            </div>
            {items.length === 0 ? (
              <>
                <h2 className="text-base font-semibold text-slate-800">
                  你的資訊消化簡表目前是空的
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  在頁面任意處按下{' '}
                  <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                    Ctrl / Cmd + V
                  </kbd>{' '}
                  即可零摩擦貼上 YouTube、Instagram、文章連結或純文字筆記，自動啟用 7 天保鮮期。
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handlePasteButtonClick}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
                  >
                    <ClipboardPaste className="h-4 w-4" />
                    貼上第一個連結
                  </button>
                  <button
                    type="button"
                    onClick={handleSeedDemoItems}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Sparkles className="h-4 w-4 text-indigo-500" />
                    載入 3 筆範例體驗
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-sm font-semibold text-slate-700">此篩選條件下沒有項目</h2>
                <p className="mt-1 text-xs text-slate-500">
                  試著切換上方的狀態分類或清除搜尋關鍵字。
                </p>
                {(searchQuery || typeFilter !== 'all' || statusFilter !== 'all_inbox') && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all_inbox');
                      setTypeFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    重設篩選條件
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {visibleItems.map((item) => (
              <DigestRow
                key={item.id}
                item={item}
                isExpanded={expandedId === item.id}
                isHighlighted={highlightedId === item.id}
                allKnownTags={allKnownTags}
                notebookLmUrl={settings.notebookLmUrl}
                now={now}
                onToggleExpand={() =>
                  setExpandedId((prev) => (prev === item.id ? null : item.id))
                }
                onToggleStatus={() => void handleToggleStatus(item)}
                onExtend7Days={() => void handleExtend7Days(item)}
                onTogglePermanent={() => void handleTogglePermanent(item)}
                onSetCustomDueAt={(dueAt) => void handleSetCustomDueAt(item, dueAt)}
                onDelete={() => void handleDeleteItem(item)}
                onUpdateTitle={(title) => {
                  void patchItem(item.id, { title }).then(refreshFromDb);
                }}
                onUpdateTags={(tags) => {
                  void patchItem(item.id, { tags }).then(refreshFromDb);
                }}
                onUpdateContent={(content_md) => {
                  void patchItem(item.id, { content_md }).then(refreshFromDb);
                }}
                onTagClick={(tag) => setSearchQuery(tag)}
                onNotify={notify}
              />
            ))}
          </div>
        )}

        {/* Subtle Footer Hint */}
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-4 text-[11px] text-slate-400">
          <span>
            快捷鍵：任意處按 <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-slate-500">Ctrl/Cmd+V</kbd> 直接入庫 · 逾期項目僅調淡不刪除
          </span>
          <span>共 {items.length} 筆有效資料存於本機 IndexedDB</span>
        </footer>
      </main>

      {/* Bottom-right Floating Action Button */}
      <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition hover:bg-slate-50 active:scale-95 sm:hidden"
          title="手動輸入或筆記"
          aria-label="手動輸入或筆記"
        >
          <FilePlus2 className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={handlePasteButtonClick}
          className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-xl shadow-slate-900/20 transition hover:bg-slate-800 active:scale-95"
        >
          <ClipboardPaste className="h-4 w-4" />
          + 貼上網址
        </button>
      </div>

      {/* Modals & Toasts */}
      <QuickAddModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSubmit={(rawText) => void handleQuickAdd(rawText)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        isGoogleSignedIn={isGoogleSignedIn}
        isSyncing={isSyncing}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onGoogleConnect={handleGoogleConnectAndSync}
        onGoogleSyncNow={handleSyncButtonClick}
        onGoogleDisconnect={handleGoogleDisconnect}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onNotify={notify}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
