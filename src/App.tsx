import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ClipboardPaste,
  Cloud,
  CloudOff,
  FilePlus2,
  Inbox,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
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
import { useTheme } from './hooks/useTheme';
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
  { value: 'all', label: '全部' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'instagram', label: 'IG' },
  { value: 'article', label: '文章' },
  { value: 'note', label: '筆記' },
];

export function App() {
  const { preference: themePref, cycleTheme } = useTheme();
  const searchInputId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<DigestItem[]>([]);
  const [dirtyCount, setDirtyCount] = useState(0);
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
    }, 3000);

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
            `同步完成（共 ${result.mergedCount} 筆，拉取 ${result.pulledCount}、推送 ${result.pushedCount}）`,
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

  // Initial load, URL ?add= intake, and silent auto-sync if token is valid
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      await refreshFromDb();
      if (!active) return;
      setIsLoaded(true);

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

  // Refresh expiry badges every minute
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Global Ctrl+V / Cmd+V paste intake & "/" search focus shortcut
  useEffect(() => {
    const isEditable = (el: HTMLElement | null) =>
      Boolean(
        el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.isContentEditable)
      );

    const onGlobalPaste = (event: ClipboardEvent) => {
      if (quickAddOpen || settingsOpen) return;
      if (
        isEditable(event.target as HTMLElement | null) ||
        isEditable(document.activeElement as HTMLElement | null)
      ) {
        return;
      }

      const pastedText = event.clipboardData?.getData('text') ?? '';
      if (!pastedText.trim()) return;

      event.preventDefault();
      void handleQuickAdd(pastedText);
    };

    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if (quickAddOpen || settingsOpen) return;
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditable(document.activeElement as HTMLElement | null)
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('paste', onGlobalPaste);
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => {
      window.removeEventListener('paste', onGlobalPaste);
      window.removeEventListener('keydown', onGlobalKeyDown);
    };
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
      // Fallback to minimal input modal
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
    notify(
      isCurrentlyPermanent ? '已取消常駐，恢復 7 天保鮮期' : '已設為常駐（永不逾期）',
      'info'
    );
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
          '## 消化原則\n- 看到好內容先貼進來，不打斷當下工作流\n- 超過 7 天還沒點開的連結會自動降淡提醒，但不刪除\n- 真正值得長期留存的才按 **∞ 常駐**',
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
      if (statusFilter === 'all_inbox' && item.status !== 'inbox') return false;
      if (statusFilter === 'fresh' && (item.status !== 'inbox' || isItemOverdue(item, now))) {
        return false;
      }
      if (statusFilter === 'overdue' && (item.status !== 'inbox' || !isItemOverdue(item, now))) {
        return false;
      }
      if (statusFilter === 'done' && item.status !== 'done') return false;

      if (typeFilter !== 'all' && item.type !== typeFilter) return false;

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

  const statusTabs: Array<{ id: StatusFilter; label: string; count: number; isAlert?: boolean }> = [
    { id: 'all_inbox', label: '全部待看', count: counts.allInbox },
    { id: 'fresh', label: '保鮮期內', count: counts.fresh },
    { id: 'overdue', label: '已逾期', count: counts.overdue, isAlert: counts.overdue > 0 },
    { id: 'done', label: '已消化', count: counts.done },
  ];

  const themeLabel =
    themePref === 'light'
      ? '切換為深色模式（目前：淺色）'
      : themePref === 'dark'
        ? '切換為跟隨系統（目前：深色）'
        : '切換為淺色模式（目前：系統）';

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] pb-28 text-[var(--text-primary)]">
      {/* Minimalist Sticky Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--cta-bg)] text-[var(--cta-text)]">
              <Inbox className="h-4 w-4" aria-hidden="true" />
            </div>
            <h1 className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Digest Inbox
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Sync Status Button */}
            <button
              type="button"
              onClick={handleSyncButtonClick}
              disabled={isSyncing}
              aria-label={isGoogleSignedIn ? '立即與 Google 試算表同步' : '連線 Google 試算表'}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              {isSyncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : isGoogleSignedIn ? (
                <Cloud className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-[var(--text-faint)]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isSyncing ? '同步中' : isGoogleSignedIn ? '已同步' : '同步'}
              </span>
              {dirtyCount > 0 && isGoogleSignedIn && !isSyncing && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[var(--warning)]"
                  title={`尚有 ${dirtyCount} 筆待同步`}
                  aria-label={`尚有 ${dirtyCount} 筆待同步`}
                />
              )}
            </button>

            {/* Theme Cycle */}
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {themePref === 'light' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : themePref === 'dark' ? (
                <Moon className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Monitor className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {/* Settings */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="開啟系統設定"
              title="系統設定"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </button>

            <span
              className="mx-1 hidden h-4 w-px bg-[var(--border-hairline)] sm:inline-block"
              aria-hidden="true"
            />

            {/* Secondary manual input on desktop */}
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
              筆記
            </button>

            {/* Single Primary Action on Desktop */}
            <button
              type="button"
              onClick={handlePasteButtonClick}
              className="hidden h-8 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3 text-xs font-semibold text-[var(--cta-text)] transition-[background-color,transform] hover:bg-[var(--cta-bg-hover)] active:scale-[0.98] sm:inline-flex"
            >
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              + 貼上網址
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 sm:pt-8">
        {/* Whitespace-Separated Control Bar (No Heavy Boxes) */}
        <section aria-label="篩選與搜尋" className="mb-5 space-y-4">
          {/* Status Tabs + Sort Mode */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="消化狀態">
              {statusTabs.map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] leading-none ${
                        tab.isAlert && !active
                          ? 'bg-[var(--danger-bg)] text-[var(--danger)] font-medium'
                          : active
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                            : 'text-[var(--text-faint)]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Segmented Sort Toggle */}
            <div
              className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 p-0.5 text-xs"
              role="group"
              aria-label="排序方式"
            >
              <button
                type="button"
                onClick={() => setSortMode('urgency')}
                aria-pressed={sortMode === 'urgency'}
                className={`h-7 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                  sortMode === 'urgency'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                緊迫度優先
              </button>
              <button
                type="button"
                onClick={() => setSortMode('freshness')}
                aria-pressed={sortMode === 'freshness'}
                className={`h-7 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                  sortMode === 'freshness'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                新鮮度優先
              </button>
            </div>
          </div>

          {/* Search Input + Type Filter Pills */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <label htmlFor={searchInputId} className="sr-only">
                搜尋標題、網域、標籤或筆記
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]"
                aria-hidden="true"
              />
              <input
                id={searchInputId}
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) {
                    setSearchQuery('');
                  }
                }}
                placeholder="搜尋標題、網域、標籤或筆記…"
                className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-8 pr-12 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] transition-[border-color] focus:border-[var(--border-strong)] sm:text-[13px]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清除搜尋關鍵字"
                  className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-faint)] sm:inline-block"
                >
                  /
                </kbd>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="內容類型篩選">
              {TYPE_FILTER_OPTIONS.map((opt) => {
                const active = typeFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTypeFilter(opt.value)}
                    className={`h-8 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Unified Digest Surface (Skeleton / Empty / Hairline List) */}
        {!isLoaded ? (
          <div
            aria-busy="true"
            aria-label="載入清單中"
            className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl bg-[var(--bg-surface)]"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex h-14 items-center gap-3 px-4">
                <div className="h-4 w-4 rounded-full bg-[var(--bg-subtle)]" />
                <div className="h-5 w-5 rounded-md bg-[var(--bg-subtle)]" />
                <div className="h-3.5 flex-1 max-w-xs rounded bg-[var(--bg-subtle)]" />
                <div className="ml-auto h-5 w-16 rounded-md bg-[var(--bg-subtle)]" />
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-surface)] px-6 py-16 text-center"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
              <Inbox className="h-5 w-5" aria-hidden="true" />
            </div>
            {items.length === 0 ? (
              <>
                <h2 className="text-balance text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  收件匣目前清空
                </h2>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
                  在任意處按下{' '}
                  <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    Ctrl / ⌘ + V
                  </kbd>{' '}
                  即可貼入 YouTube、Instagram、文章連結或純文字筆記，自動啟用 7 天保鮮期。
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleSeedDemoItems}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    載入範例體驗
                  </button>
                  <button
                    type="button"
                    onClick={handlePasteButtonClick}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition-colors hover:bg-[var(--cta-bg-hover)]"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                    貼上第一個連結
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-balance text-sm font-semibold text-[var(--text-primary)]">
                  沒有符合條件的項目
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  試著切換狀態頁籤或清除搜尋關鍵字。
                </p>
                {(searchQuery || typeFilter !== 'all' || statusFilter !== 'all_inbox') && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all_inbox');
                      setTypeFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-4 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    重設篩選條件
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div
            className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl bg-[var(--bg-surface)]"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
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

        {/* Quiet Operational Footer */}
        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[var(--text-faint)]">
          <span>
            <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 font-mono text-[10px] text-[var(--text-muted)]">
              Ctrl/⌘+V
            </kbd>{' '}
            入庫 ·{' '}
            <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 font-mono text-[10px] text-[var(--text-muted)]">
              /
            </kbd>{' '}
            搜尋 · 逾期僅調淡不刪除
          </span>
          <span className="tabular-nums">本機 IndexedDB · 共 {items.length} 筆</span>
        </footer>
      </main>

      {/* Mobile-Only Floating Action Bar (ensures strictly ONE primary CTA per viewport) */}
      <div className="fixed bottom-5 right-4 z-40 flex items-center gap-2 sm:hidden">
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label="手動輸入或筆記"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
          style={{ boxShadow: 'var(--shadow-elevated)' }}
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={handlePasteButtonClick}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-text)] transition-transform active:scale-95"
          style={{ boxShadow: 'var(--shadow-elevated)' }}
        >
          <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
          + 貼上網址
        </button>
      </div>

      {/* Modals & Live Toasts */}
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
