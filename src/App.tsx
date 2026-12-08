import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Menu,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { AddItemModal, type CreateItemPayload } from './components/AddItemModal';
import { BatchImportModal } from './components/BatchImportModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { ItemDetailPane } from './components/ItemDetailPane';
import { ItemRow } from './components/ItemRow';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar, type TagCount } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import {
  bulkCreateItems,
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
import { syncWithGitHubGist } from './services/gistSync';
import {
  clearGoogleAccessToken,
  getValidGoogleAccessToken,
  requestGoogleAccessToken,
  syncWithGoogleSheet,
} from './services/googleSync';
import {
  getStoredSupabaseSession,
  handleSupabaseAuthCallback,
  sendSupabaseMagicLink,
  startSupabaseOAuth,
  supabaseSignOut,
  syncWithSupabase,
  type SupabaseOAuthProvider,
} from './services/supabaseSync';
import type {
  AppSettings,
  DigestItem,
  ListView,
  SortMode,
  SyncProvider,
  ToastMessage,
  TypeFilter,
} from './types';
import type { ImportCandidate } from './utils/batchImport';
import { DAY_MS, sortDigestItems } from './utils/expiry';
import { parsePairingHash } from './utils/pairing';
import {
  cleanUrl,
  detectItemType,
  extractDomain,
  extractFirstUrl,
  fetchYouTubeOEmbedTitle,
  parseQuickAddInput,
} from './utils/urlParser';

const TYPE_LABELS: Record<Exclude<TypeFilter, 'all'>, string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  facebook: 'FB Reels',
  article: '網頁文章',
  note: '純筆記',
};

export function App() {
  const { theme, toggleTheme } = useTheme();
  const searchInputId = useId();
  const sortSelectId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<DigestItem[]>([]);
  const [dirtyCount, setDirtyCount] = useState(0);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);

  const [listView, setListView] = useState<ListView>('active');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailFullWidth, setDetailFullWidth] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [sidebarCollapsedDesktop, setSidebarCollapsedDesktop] = useState<boolean>(() => {
    try {
      return localStorage.getItem('read_it_later_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalNotice, setAddModalNotice] = useState<string | null>(null);
  const [batchImportOpen, setBatchImportOpen] = useState(false);
  const [cloudSyncOpen, setCloudSyncOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [gistAuthError, setGistAuthError] = useState(false);
  const [isSupabaseSignedIn, setIsSupabaseSignedIn] = useState<boolean>(
    () => Boolean(getStoredSupabaseSession())
  );
  const [isGoogleSignedIn, setIsGoogleSignedIn] = useState<boolean>(
    () => Boolean(getValidGoogleAccessToken())
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [now, setNow] = useState(() => Date.now());

  const handledUrlAddRef = useRef(false);
  const handledPairRef = useRef(false);
  const highlightTimerRef = useRef<number | null>(null);
  const autoSyncTimerRef = useRef<number | null>(null);

  const providerStatus = useMemo(
    () => ({
      gist: Boolean(settings.githubToken.trim()) && !gistAuthError,
      supabase:
        Boolean(settings.supabaseUrl.trim() && settings.supabaseAnonKey.trim()) &&
        isSupabaseSignedIn,
      google: isGoogleSignedIn,
    }),
    [
      gistAuthError,
      isGoogleSignedIn,
      isSupabaseSignedIn,
      settings.githubToken,
      settings.supabaseAnonKey,
      settings.supabaseUrl,
    ]
  );

  const isActiveProviderConnected = providerStatus[settings.syncProvider];

  const syncStatusLabel = useMemo(() => {
    if (settings.syncProvider === 'gist') {
      if (!providerStatus.gist) return '雲端設定';
      return settings.githubUsername ? `Gist · @${settings.githubUsername}` : 'Gist 已連線';
    }
    if (settings.syncProvider === 'supabase') {
      if (!providerStatus.supabase) return '雲端設定';
      return settings.supabaseEmail ? `Supabase · ${settings.supabaseEmail}` : 'Supabase 已連線';
    }
    return providerStatus.google ? 'Google Sheets 已連線' : '雲端設定';
  }, [
    providerStatus.gist,
    providerStatus.google,
    providerStatus.supabase,
    settings.githubUsername,
    settings.supabaseEmail,
    settings.syncProvider,
  ]);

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
          setListView(
            duplicate.status === 'done' ? 'done' : duplicate.due_at === 0 ? 'saved' : 'active'
          );
          setTypeFilter('all');
          setSelectedTag(null);
          setSearchQuery('');
          setSelectedId(duplicate.id);
          triggerHighlight(duplicate.id);
          notify('此網址已在列表中，已為您定位該項目', 'warning');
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

      setListView(dueAt === 0 ? 'saved' : 'active');
      setTypeFilter('all');
      setSelectedTag(null);
      setSearchQuery('');
      triggerHighlight(newItem.id);

      const typeLabel =
        newItem.type === 'youtube'
          ? 'YouTube 影片'
          : newItem.type === 'instagram'
            ? 'Instagram 內容'
            : newItem.type === 'facebook'
              ? 'Facebook / Reels'
              : newItem.type === 'article'
                ? '網頁文章'
                : '純筆記';

      notify(
        newItem.type === 'youtube'
          ? `已快速加入 ${typeLabel}，正在背景補抓片名…`
          : `已快速加入 ${typeLabel}`,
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

  const handleStructuredAdd = useCallback(
    async (payload: CreateItemPayload) => {
      const timestamp = Date.now();

      if (payload.mode === 'note') {
        const cleanBody = payload.contentMd.trim();
        const fallbackTitle = cleanBody.replace(/\s+/g, ' ').slice(0, 40);
        const finalTitle =
          payload.title ||
          (cleanBody.length > 40 ? `${fallbackTitle}…` : fallbackTitle) ||
          '未命名筆記';

        const newItem: DigestItem = {
          id: createUuid(),
          type: 'note',
          title: finalTitle,
          url: '',
          domain: '',
          content_md: payload.contentMd,
          tags: payload.tags,
          status: 'inbox',
          due_at: payload.dueAt,
          created_at: timestamp,
          updated_at: timestamp,
          deleted: false,
          sync_state: 'dirty',
        };

        await createItem(newItem);
        await refreshFromDb();
        setListView(payload.dueAt === 0 ? 'saved' : 'active');
        setTypeFilter('all');
        setSelectedTag(null);
        setSearchQuery('');
        setSelectedId(newItem.id);
        triggerHighlight(newItem.id);
        notify(payload.dueAt === 0 ? '已新增純筆記並放入「珍藏」' : '已新增純筆記', 'success');
        return;
      }

      const parsed = parseQuickAddInput(payload.urlInput, timestamp);

      if (parsed.url) {
        const duplicate = await findDuplicateByUrl(parsed.url);
        if (duplicate) {
          setListView(
            duplicate.status === 'done' ? 'done' : duplicate.due_at === 0 ? 'saved' : 'active'
          );
          setTypeFilter('all');
          setSelectedTag(null);
          setSearchQuery('');
          setSelectedId(duplicate.id);
          triggerHighlight(duplicate.id);
          notify('此網址已在列表中，已為您定位該項目', 'warning');
          return;
        }
      }

      const finalTitle = payload.title || parsed.title;
      const finalContent = payload.contentMd.trim() ? payload.contentMd : parsed.content_md;

      const newItem: DigestItem = {
        id: createUuid(),
        type: parsed.type,
        title: finalTitle,
        url: parsed.url,
        domain: parsed.domain,
        content_md: finalContent,
        tags: payload.tags,
        status: 'inbox',
        due_at: payload.dueAt,
        created_at: timestamp,
        updated_at: timestamp,
        deleted: false,
        sync_state: 'dirty',
      };

      await createItem(newItem);
      await refreshFromDb();
      setListView(payload.dueAt === 0 ? 'saved' : 'active');
      setTypeFilter('all');
      setSelectedTag(null);
      setSearchQuery('');
      triggerHighlight(newItem.id);

      const shouldFetchYoutubeTitle = !payload.title && parsed.needsYoutubeOEmbed && Boolean(newItem.url);
      notify(
        shouldFetchYoutubeTitle
          ? '已新增 YouTube 影片，正在背景補抓片名…'
          : payload.dueAt === 0
            ? '已新增並放入「珍藏」'
            : '已新增至列表',
        'success'
      );

      if (shouldFetchYoutubeTitle) {
        void fetchYouTubeOEmbedTitle(newItem.url).then(async (realTitle) => {
          if (!realTitle) return;
          await patchItem(newItem.id, { title: realTitle });
          await refreshFromDb();
        });
      }
    },
    [notify, refreshFromDb, triggerHighlight]
  );

  const runProviderSync = useCallback(
    async (
      provider: SyncProvider,
      options?: { silent?: boolean; explicitGistToken?: string; explicitGoogleToken?: string }
    ) => {
      const silent = options?.silent ?? false;
      setIsSyncing(true);
      try {
        if (provider === 'gist') {
          const res = await syncWithGitHubGist(options?.explicitGistToken);
          setGistAuthError(false);
          await refreshFromDb();
          if (!silent) {
            notify(
              `GitHub Gist 同步完成（共 ${res.mergedCount} 筆，拉取 ${res.pulledCount}、推送 ${res.pushedCount}）`,
              'success'
            );
          }
        } else if (provider === 'supabase') {
          const res = await syncWithSupabase();
          setIsSupabaseSignedIn(true);
          await refreshFromDb();
          if (!silent) {
            notify(
              `Supabase 同步完成（共 ${res.mergedCount} 筆，拉取 ${res.pulledCount}、推送 ${res.pushedCount}）`,
              'success'
            );
          }
        } else {
          const token = options?.explicitGoogleToken ?? getValidGoogleAccessToken();
          if (!token) {
            throw new Error('GOOGLE_AUTH_REQUIRED');
          }
          const res = await syncWithGoogleSheet(token);
          setIsGoogleSignedIn(true);
          await refreshFromDb();
          if (!silent) {
            notify(
              `Google Sheets 同步完成（共 ${res.mergedCount} 筆，拉取 ${res.pulledCount}、推送 ${res.pushedCount}）`,
              'success'
            );
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '同步失敗';
        if (message === 'AUTH_INVALID') {
          setGistAuthError(true);
          notify('GitHub Token 無效或已過期，請到系統設定重新貼上', 'error');
        } else if (message === 'AUTH_REQUIRED') {
          setIsSupabaseSignedIn(false);
          if (!silent) notify('Supabase 登入已過期，請到系統設定重新登入', 'warning');
        } else if (message === 'AUTH_EXPIRED' || message === 'GOOGLE_AUTH_REQUIRED') {
          setIsGoogleSignedIn(false);
          if (!silent) notify('Google 授權已過期，請重新登入以同步試算表', 'warning');
        } else if (!silent) {
          notify(`同步失敗：${message}`, 'error');
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [notify, refreshFromDb]
  );

  // Initial load, URL ?add= intake, and silent auto-sync for active connected provider
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      // 1. Handle #pair=... cross-device pairing link (never hits server logs)
      if (!handledPairRef.current) {
        const pair = parsePairingHash(window.location.hash);
        if (pair) {
          handledPairRef.current = true;
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${window.location.search}`
          );

          const patch: Partial<Omit<AppSettings, 'id'>> = {
            syncProvider: pair.provider,
            ...(typeof pair.autoSync === 'boolean' ? { autoSync: pair.autoSync } : {}),
            ...(pair.githubToken ? { githubToken: pair.githubToken } : {}),
            ...(pair.gistId ? { gistId: pair.gistId } : {}),
            ...(pair.supabaseUrl ? { supabaseUrl: pair.supabaseUrl } : {}),
            ...(pair.supabaseAnonKey ? { supabaseAnonKey: pair.supabaseAnonKey } : {}),
            ...(pair.googleClientId ? { googleClientId: pair.googleClientId } : {}),
            ...(pair.spreadsheetId ? { spreadsheetId: pair.spreadsheetId } : {}),
          };

          await updateSettings(patch);
          await refreshFromDb();
          if (!active) return;
          setIsLoaded(true);

          if (pair.provider === 'gist' && pair.githubToken) {
            setGistAuthError(false);
            notify('已套用跨裝置配對設定，正在同步 GitHub Gist…', 'info');
            await runProviderSync('gist', { explicitGistToken: pair.githubToken, silent: false });
          } else {
            setCloudSyncOpen(true);
            notify('已套用配對設定，請點擊登入按鈕完成雲端連線', 'success');
          }
          return;
        }
      }

      // 2. Handle Supabase OAuth PKCE (?code=...) or Magic Link (#access_token=...) callback
      const callbackResult = await handleSupabaseAuthCallback();
      if (!active) return;

      const currentSettings = await getSettings();
      await refreshFromDb();
      if (!active) return;
      setIsLoaded(true);

      if (callbackResult.error) {
        notify(`Supabase 登入失敗：${callbackResult.error}`, 'error');
      } else if (callbackResult.session) {
        setIsSupabaseSignedIn(true);
        notify(`Supabase 登入成功（${callbackResult.session.email || '已驗證'}），正在同步…`, 'success');
        await runProviderSync('supabase', { silent: false });
        return;
      }

      // 3. Handle /?add=... and Android PWA Web Share Target (?title=...&text=...&url=...)
      if (!handledUrlAddRef.current) {
        handledUrlAddRef.current = true;
        const params = new URLSearchParams(window.location.search);
        const rawAdd = (params.get('add') || '').trim();
        const rawUrl = (params.get('url') || '').trim();
        const rawText = (params.get('text') || '').trim();
        const rawTitle = (params.get('title') || '').trim();

        let addPayload = rawAdd;
        if (!addPayload && (rawUrl || rawText || rawTitle)) {
          const parts: string[] = [];
          if (rawTitle && !rawText.includes(rawTitle)) parts.push(rawTitle);
          if (rawText) parts.push(rawText);
          if (rawUrl && !rawText.includes(rawUrl)) parts.push(rawUrl);
          addPayload = parts.join(' ').trim();
        }

        if (addPayload) {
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

      if (currentSettings.syncProvider === 'gist' && currentSettings.githubToken.trim()) {
        await runProviderSync('gist', { silent: true });
      } else if (
        currentSettings.syncProvider === 'supabase' &&
        currentSettings.supabaseUrl.trim() &&
        currentSettings.supabaseAnonKey.trim() &&
        getStoredSupabaseSession()
      ) {
        await runProviderSync('supabase', { silent: true });
      } else if (currentSettings.syncProvider === 'google' && getValidGoogleAccessToken()) {
        await runProviderSync('google', { silent: true });
      }
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, [handleQuickAdd, refreshFromDb, runProviderSync]);

  // Debounced background auto-sync (3s) whenever local changes exist
  useEffect(() => {
    if (
      !isLoaded ||
      !settings.autoSync ||
      !isActiveProviderConnected ||
      dirtyCount === 0 ||
      isSyncing
    ) {
      return;
    }

    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
    }

    autoSyncTimerRef.current = window.setTimeout(() => {
      void runProviderSync(settings.syncProvider, { silent: true });
      autoSyncTimerRef.current = null;
    }, 3000);

    return () => {
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
    };
  }, [
    dirtyCount,
    isActiveProviderConnected,
    isLoaded,
    isSyncing,
    runProviderSync,
    settings.autoSync,
    settings.syncProvider,
  ]);

  // Refresh expiry styles every minute
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Global Ctrl+V / Cmd+V paste intake, "/" search shortcut, Escape closes detail pane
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
      if (addModalOpen || settingsOpen || cloudSyncOpen || batchImportOpen) return;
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
      if (addModalOpen || settingsOpen || cloudSyncOpen || batchImportOpen) return;

      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditable(document.activeElement as HTMLElement | null)
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        event.key === 'Escape' &&
        selectedId &&
        !isEditable(document.activeElement as HTMLElement | null)
      ) {
        setSelectedId(null);
        setDetailFullWidth(false);
      }
    };

    window.addEventListener('paste', onGlobalPaste);
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => {
      window.removeEventListener('paste', onGlobalPaste);
      window.removeEventListener('keydown', onGlobalKeyDown);
    };
  }, [addModalOpen, batchImportOpen, cloudSyncOpen, handleQuickAdd, selectedId, settingsOpen]);

  // Smart Quick Add: checks clipboard permission & content first; falls back cleanly to AddItemModal
  const handleQuickAddButtonClick = async () => {
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      setAddModalNotice('此瀏覽器環境未開放自動讀取剪貼簿，請直接於下方貼上網址或填寫內容。');
      setAddModalOpen(true);
      return;
    }

    try {
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        try {
          const perm = await navigator.permissions.query({
            name: 'clipboard-read' as PermissionName,
          });
          if (perm.state === 'denied') {
            setAddModalNotice('瀏覽器已封鎖剪貼簿讀取權限，請直接於下方手動貼上。');
            setAddModalOpen(true);
            return;
          }
        } catch {
          // Some browsers (e.g. Safari/Firefox) don't support querying clipboard-read; continue to readText
        }
      }

      const clipText = (await navigator.clipboard.readText()).trim();
      if (!clipText) {
        setAddModalNotice('剪貼簿目前沒有文字內容，請直接於下方輸入網址或筆記。');
        setAddModalOpen(true);
        return;
      }

      await handleQuickAdd(clipText);
    } catch {
      setAddModalNotice('尚未允許讀取剪貼簿，請直接於下方貼上網址或新增筆記。');
      setAddModalOpen(true);
    }
  };

  const handleOpenAddModal = () => {
    setAddModalNotice(null);
    setAddModalOpen(true);
  };

  const handleGistConnectAndSync = async (token: string) => {
    setGistAuthError(false);
    await updateSettings({ syncProvider: 'gist', githubToken: token });
    await runProviderSync('gist', { explicitGistToken: token, silent: false });
  };

  const handleGistDisconnect = async () => {
    setGistAuthError(false);
    const updated = await updateSettings({
      githubToken: '',
      githubUsername: '',
      gistId: '',
      gistUrl: '',
    });
    setSettings(updated);
    notify('已中斷 GitHub Gist 連線並清除本機 Token', 'info');
  };

  const handleSupabaseOAuth = async (
    url: string,
    anonKey: string,
    provider: SupabaseOAuthProvider
  ) => {
    try {
      await startSupabaseOAuth(url, anonKey, provider);
    } catch (err) {
      notify(err instanceof Error ? err.message : '無法啟動 OAuth 登入', 'error');
    }
  };

  const handleSupabaseMagicLink = async (url: string, anonKey: string, email: string) => {
    setIsSyncing(true);
    try {
      await sendSupabaseMagicLink(url, anonKey, email);
      notify(`已寄送免密碼登入連結至 ${email}，請至信箱點擊連結完成登入`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '寄送登入連結失敗', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSupabaseSignOut = async () => {
    await supabaseSignOut();
    setIsSupabaseSignedIn(false);
    await refreshFromDb();
    notify('已登出 Supabase，本機列表資料完整保留', 'info');
  };

  const handleGoogleConnectAndSync = async (clientId: string) => {
    try {
      setIsSyncing(true);
      const currentSettings = await getSettings();
      const token = await requestGoogleAccessToken(
        clientId,
        currentSettings.spreadsheetId ? '' : 'consent'
      );
      await updateSettings({ syncProvider: 'google', googleClientId: clientId });
      setIsGoogleSignedIn(true);
      await runProviderSync('google', { explicitGoogleToken: token, silent: false });
    } catch (err) {
      setIsSyncing(false);
      notify(err instanceof Error ? err.message : 'Google 授權失敗', 'error');
    }
  };

  const handleGoogleDisconnect = () => {
    clearGoogleAccessToken();
    setIsGoogleSignedIn(false);
    notify('已中斷 Google Sheets 連線，本機列表資料完整保留', 'info');
  };

  const handleSidebarSyncClick = async () => {
    const currentSettings = await getSettings();
    const activeProvider = currentSettings.syncProvider;

    if (activeProvider === 'gist') {
      if (!currentSettings.githubToken.trim()) {
        setCloudSyncOpen(true);
        notify('請選擇並設定雲端同步服務（GitHub Gist / Supabase / Google Sheets）', 'info');
        return;
      }
      await runProviderSync('gist', { silent: false });
      return;
    }

    if (activeProvider === 'supabase') {
      if (
        !currentSettings.supabaseUrl.trim() ||
        !currentSettings.supabaseAnonKey.trim() ||
        !getStoredSupabaseSession()
      ) {
        setCloudSyncOpen(true);
        notify('請先於雲端設定登入您的 Supabase 帳號', 'info');
        return;
      }
      await runProviderSync('supabase', { silent: false });
      return;
    }

    // Google Sheets
    const token = getValidGoogleAccessToken();
    if (token) {
      await runProviderSync('google', { explicitGoogleToken: token, silent: false });
      return;
    }
    if (!currentSettings.googleClientId.trim()) {
      setCloudSyncOpen(true);
      notify('請先於雲端設定填入 Google Client ID，或改選 GitHub Gist / Supabase', 'info');
      return;
    }
    await handleGoogleConnectAndSync(currentSettings.googleClientId);
  };

  const handleToggleStatus = async (item: DigestItem) => {
    const nextStatus = item.status === 'done' ? 'inbox' : 'done';
    await patchItem(item.id, { status: nextStatus });
    await refreshFromDb();
    notify(
      nextStatus === 'done'
        ? `已完成並移至「已完成」：${item.title}`
        : `已移回「全部列表」：${item.title}`,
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
    notify('已延長 7 天提醒期限', 'success');
  };

  const handleTogglePermanent = async (item: DigestItem) => {
    const isCurrentlyPermanent = item.due_at === 0;
    const prevDueAt = item.due_at;
    const restoreDays = settings.defaultExpiryDays > 0 ? settings.defaultExpiryDays : 7;
    const nextDue = isCurrentlyPermanent ? Date.now() + restoreDays * DAY_MS : 0;
    await patchItem(item.id, { due_at: nextDue });
    await refreshFromDb();
    notify(
      isCurrentlyPermanent
        ? `已從「珍藏」移回全部列表：${item.title}`
        : `已移至「珍藏」：${item.title}`,
      'info',
      {
        label: '復原',
        onClick: () => {
          void patchItem(item.id, { due_at: prevDueAt }).then(refreshFromDb);
        },
      }
    );
  };

  const handleSetCustomDueAt = async (item: DigestItem, dueAt: number) => {
    await patchItem(item.id, { due_at: dueAt });
    await refreshFromDb();
    notify('已更新提醒期限', 'success');
  };

  const handleUpdateUrl = async (item: DigestItem, rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      await patchItem(item.id, { url: '', domain: '', type: 'note' });
      await refreshFromDb();
      notify('已清除網址並轉為純筆記', 'info');
      return;
    }

    const extracted = extractFirstUrl(trimmed);
    if (!extracted) {
      notify('請輸入有效的 http:// 或 https:// 網址', 'warning');
      return;
    }

    const normalizedUrl = cleanUrl(extracted);
    const domain = extractDomain(normalizedUrl);
    const type = detectItemType(normalizedUrl);

    await patchItem(item.id, { url: normalizedUrl, domain, type });
    await refreshFromDb();
    notify('已更新網址並同步偵測類型', 'success');
  };

  const handleDeleteItem = async (item: DigestItem) => {
    await softDeleteItem(item.id);
    if (selectedId === item.id) {
      setSelectedId(null);
      setDetailFullWidth(false);
    }
    await refreshFromDb();
    notify(`已刪除：${item.title}`, 'info', {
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

  const handleBatchImportConfirm = async (
    candidates: ImportCandidate[],
    options: { extraTags: string[]; dueAt: number }
  ) => {
    const nowTs = Date.now();
    const newItems: DigestItem[] = candidates.map((cand) => ({
      id: createUuid(),
      type: cand.type,
      title: cand.title,
      url: cand.url,
      domain: cand.domain,
      content_md: cand.content_md,
      tags: Array.from(new Set([...cand.tags, ...options.extraTags])),
      status: 'inbox',
      due_at: options.dueAt,
      created_at: cand.created_at || nowTs,
      updated_at: nowTs,
      deleted: false,
      sync_state: 'dirty',
    }));

    await bulkCreateItems(newItems);
    await refreshFromDb();
    setListView(options.dueAt === 0 ? 'saved' : 'active');
    setTypeFilter('all');
    setSelectedTag(null);
    setSearchQuery('');
    notify(
      options.dueAt === 0
        ? `已成功批次匯入 ${newItems.length} 筆項目至「珍藏」！`
        : `已成功批次匯入 ${newItems.length} 筆項目！`,
      'success'
    );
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
    a.download = `read-it-later-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`已匯出 ${allItems.length} 筆備份資料`, 'success');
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
          '## 重點筆記\n- 採用 Local-first 架構，離線讀寫零延遲\n- [ ] 測試 IndexedDB 索引效能\n- [ ] 使用上方 AI 快捷按鈕整理摘要',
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
        title: 'IndexedDB 實戰：建立高效能離線 Web App',
        url: 'https://web.dev/articles/indexeddb',
        domain: 'web.dev',
        content_md: '### 閱讀重點\n1. 非同步交易效能比較\n2. 搭配 Google Sheets 做跨裝置同步',
        tags: ['前端', 'IndexedDB'],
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
        title: '閱讀清單管理備忘',
        url: '',
        domain: '',
        content_md:
          '## 使用方式\n- 點擊右上「快速加入」可直接讀剪貼簿，或按「+ 新增」填寫完整欄位與純筆記\n- 逾期項目會以紅線標示提醒，絕不會自動刪除\n- 長期保留的資料可按 `∞` 設為常駐',
        tags: ['筆記'],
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
    setSelectedId(demoItems[0].id);
    notify('已載入 3 筆範例資料，點擊列表項目即可於右側檢視與筆記', 'success');
  };

  const sidebarCounts = useMemo(() => {
    let active = 0;
    let saved = 0;
    let done = 0;
    let youtube = 0;
    let instagram = 0;
    let facebook = 0;
    let article = 0;
    let note = 0;

    for (const item of items) {
      const isDone = item.status === 'done';
      const isSaved = !isDone && item.due_at === 0;
      const isActive = !isDone && item.due_at > 0;

      if (isDone) done++;
      else if (isSaved) saved++;
      else active++;

      const inCurrentView =
        listView === 'done' ? isDone : listView === 'saved' ? isSaved : isActive;
      if (inCurrentView) {
        if (item.type === 'youtube') youtube++;
        else if (item.type === 'instagram') instagram++;
        else if (item.type === 'facebook') facebook++;
        else if (item.type === 'article') article++;
        else if (item.type === 'note') note++;
      }
    }

    return { active, saved, done, youtube, instagram, facebook, article, note };
  }, [items, listView]);

  const sidebarTags = useMemo<TagCount[]>(() => {
    const freq = new Map<string, number>();
    for (const item of items) {
      const isDone = item.status === 'done';
      const isSaved = !isDone && item.due_at === 0;
      const isActive = !isDone && item.due_at > 0;
      const inCurrentView =
        listView === 'done' ? isDone : listView === 'saved' ? isSaved : isActive;
      if (!inCurrentView) continue;
      for (const tag of item.tags) {
        freq.set(tag, (freq.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [items, listView]);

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
      if (listView === 'active' && (item.status !== 'inbox' || item.due_at === 0)) return false;
      if (listView === 'saved' && (item.status !== 'inbox' || item.due_at !== 0)) return false;
      if (listView === 'done' && item.status !== 'done') return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (selectedTag && !item.tags.includes(selectedTag)) return false;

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
  }, [items, listView, typeFilter, selectedTag, searchQuery, sortMode, now]);

  const selectedItem = useMemo(
    () => (selectedId ? items.find((i) => i.id === selectedId) ?? null : null),
    [items, selectedId]
  );

  const existingUrlSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.url) set.add(item.url);
    }
    return set;
  }, [items]);

  const hasActiveFilters = Boolean(searchQuery || typeFilter !== 'all' || selectedTag);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Left Admin Sidebar */}
      <Sidebar
        openMobile={sidebarOpenMobile}
        onCloseMobile={() => setSidebarOpenMobile(false)}
        collapsedDesktop={sidebarCollapsedDesktop}
        onToggleCollapseDesktop={() => {
          setSidebarCollapsedDesktop((prev) => {
            const next = !prev;
            try {
              localStorage.setItem('read_it_later_sidebar_collapsed', next ? '1' : '0');
            } catch {
              // ignore
            }
            return next;
          });
        }}
        listView={listView}
        onSelectListView={(view) => {
          setListView(view);
          setSelectedTag(null);
        }}
        typeFilter={typeFilter}
        onSelectTypeFilter={setTypeFilter}
        selectedTag={selectedTag}
        onSelectTag={setSelectedTag}
        counts={sidebarCounts}
        tags={sidebarTags}
        isSyncConnected={isActiveProviderConnected}
        syncStatusLabel={syncStatusLabel}
        isSyncing={isSyncing}
        dirtyCount={dirtyCount}
        onSyncNow={() => void handleSidebarSyncClick()}
        onOpenBatchImport={() => setBatchImportOpen(true)}
        onOpenCloudSync={() => setCloudSyncOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Admin Toolbar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 sm:px-5">
          {/* Left: Mobile Menu + Current View Title */}
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpenMobile(true)}
              aria-label="開啟側邊導覽選單"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <h1 className="truncate text-sm font-semibold tracking-[-0.01em] text-[var(--text-primary)] sm:text-[15px]">
              {listView === 'done' ? '已完成' : listView === 'saved' ? '珍藏' : '全部列表'}
            </h1>

            {typeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className="hidden items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] sm:inline-flex"
              >
                {TYPE_LABELS[typeFilter]}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}

            {selectedTag && (
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className="hidden items-center gap-1 rounded-md bg-[var(--bg-selected)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] sm:inline-flex"
              >
                #{selectedTag}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Center: Search */}
          <div className="relative hidden max-w-md flex-1 md:block">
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
                if (e.key === 'Escape' && searchQuery) setSearchQuery('');
              }}
              placeholder="搜尋標題、網域、標籤或筆記…"
              className="h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] pl-8 pr-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清除搜尋"
                className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-faint)]"
              >
                /
              </kbd>
            )}
          </div>

          {/* Right: Sort + Light/Dark Toggle + 快速加入 + 新增 */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <label htmlFor={sortSelectId} className="sr-only">
              排序方式
            </label>
            <select
              id={sortSelectId}
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            >
              <option value="newest">最新加入</option>
              <option value="urgency">快到期優先</option>
              <option value="freshness">逾期沉底</option>
            </select>

            {/* Icon-only Light / Dark Mode Switch in Top Bar */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切換為日間淺色模式' : '切換為夜間深色模式'}
              title={theme === 'dark' ? '切換為日間模式' : '切換為夜間模式'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#fbbf24]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {/* 快速加入 (Smart Clipboard) */}
            <button
              type="button"
              onClick={() => void handleQuickAddButtonClick()}
              title="直接從剪貼簿快速加入（未授權或為空時會開啟新增視窗）"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
            >
              <Zap className="h-3.5 w-3.5 text-[var(--warning)]" aria-hidden="true" />
              <span>快速加入</span>
            </button>

            {/* 新增 (Full Structured Form for Link or Pure Note) */}
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-bg-hover)] active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>新增</span>
            </button>
          </div>
        </header>

        {/* Mobile Search Bar */}
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 md:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="搜尋標題、網域、標籤或筆記"
              placeholder="搜尋標題、網域、標籤或筆記…"
              className="h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] pl-8 pr-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清除搜尋"
                className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Master-Detail Split Body */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Center Single Flat List */}
          <main
            className={`overscroll-contain flex min-w-0 flex-col overflow-y-auto bg-[var(--bg-canvas)] ${
              selectedItem
                ? detailFullWidth
                  ? 'hidden'
                  : 'flex-1 xl:w-[46%] xl:min-w-[380px] xl:max-w-[560px] xl:flex-none xl:border-r xl:border-[var(--border-hairline)]'
                : 'flex-1'
            }`}
          >
            {/* Sub-header Bar */}
            <div className="sticky top-0 z-10 flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-sidebar)]/90 px-4 text-[11px] text-[var(--text-muted)] backdrop-blur-xs">
              <span className="tabular-nums font-medium">
                共 {visibleItems.length} 筆{hasActiveFilters ? '（已篩選）' : ''}
              </span>
              <span className="hidden sm:inline">
                按{' '}
                <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 font-mono text-[10px]">
                  Ctrl/⌘+V
                </kbd>{' '}
                直接貼上加入 · 逾期以紅線提示不刪除
              </span>
            </div>

            {!isLoaded ? (
              <div
                aria-busy="true"
                aria-label="載入列表中"
                className="divide-y divide-[var(--border-hairline)]"
              >
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex h-14 items-center gap-3 px-4">
                    <div className="h-4 w-4 rounded bg-[var(--bg-subtle)]" />
                    <div className="h-3.5 flex-1 max-w-sm rounded bg-[var(--bg-subtle)]" />
                    <div className="ml-auto h-5 w-16 rounded bg-[var(--bg-subtle)]" />
                  </div>
                ))}
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
                  <Bookmark className="h-5 w-5" aria-hidden="true" />
                </div>
                {items.length === 0 ? (
                  <>
                    <h2 className="text-balance text-sm font-semibold text-[var(--text-primary)]">
                      目前沒有儲存的項目
                    </h2>
                    <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
                      在頁面任意處按{' '}
                      <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        Ctrl / ⌘ + V
                      </kbd>{' '}
                      或點右上「快速加入 / 新增」，即可保存 YouTube、Instagram、網頁文章或純筆記。
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleSeedDemoItems}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        載入 3 筆範例
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenAddModal}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3.5 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-bg-hover)]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        新增第一筆內容
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="text-balance text-sm font-semibold text-[var(--text-primary)]">
                      沒有符合篩選條件的項目
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      試著清除搜尋關鍵字或切換左側篩選。
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setTypeFilter('all');
                          setSelectedTag(null);
                          setSearchQuery('');
                        }}
                        className="mt-4 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                      >
                        清除所有篩選
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {visibleItems.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    isSelected={selectedId === item.id}
                    isHighlighted={highlightedId === item.id}
                    isCompactLayout={Boolean(selectedItem)}
                    now={now}
                    onSelect={() => setSelectedId((prev) => (prev === item.id ? null : item.id))}
                    onToggleStatus={() => void handleToggleStatus(item)}
                    onExtend7Days={() => void handleExtend7Days(item)}
                    onTogglePermanent={() => void handleTogglePermanent(item)}
                    onDelete={() => void handleDeleteItem(item)}
                    onTagClick={(tag) => setSelectedTag((prev) => (prev === tag ? null : tag))}
                  />
                ))}
              </div>
            )}
          </main>

          {/* Right Omnivore-Style Detail / Reader Pane */}
          {selectedItem && (
            <div
              className={`${
                detailFullWidth
                  ? 'flex-1'
                  : 'absolute inset-0 z-20 xl:static xl:z-auto xl:flex-1'
              } min-w-0 bg-[var(--bg-surface)]`}
            >
              <ItemDetailPane
                item={selectedItem}
                allKnownTags={allKnownTags}
                notebookLmUrl={settings.notebookLmUrl}
                now={now}
                isExpandedFull={detailFullWidth}
                onToggleExpandFull={() => setDetailFullWidth((v) => !v)}
                onClose={() => {
                  setSelectedId(null);
                  setDetailFullWidth(false);
                }}
                onToggleStatus={() => void handleToggleStatus(selectedItem)}
                onExtend7Days={() => void handleExtend7Days(selectedItem)}
                onTogglePermanent={() => void handleTogglePermanent(selectedItem)}
                onSetCustomDueAt={(dueAt) => void handleSetCustomDueAt(selectedItem, dueAt)}
                onDelete={() => void handleDeleteItem(selectedItem)}
                onUpdateTitle={(title) => {
                  void patchItem(selectedItem.id, { title }).then(refreshFromDb);
                }}
                onUpdateUrl={(url) => void handleUpdateUrl(selectedItem, url)}
                onUpdateTags={(tags) => {
                  void patchItem(selectedItem.id, { tags }).then(refreshFromDb);
                }}
                onUpdateContent={(content_md) => {
                  void patchItem(selectedItem.id, { content_md }).then(refreshFromDb);
                }}
                onNotify={notify}
              />
            </div>
          )}
        </div>
      </div>

      {/* Modals & Live Toasts */}
      <AddItemModal
        open={addModalOpen}
        defaultExpiryDays={settings.defaultExpiryDays}
        allKnownTags={allKnownTags}
        fallbackNotice={addModalNotice}
        onClose={() => {
          setAddModalOpen(false);
          setAddModalNotice(null);
        }}
        onSubmit={(payload) => void handleStructuredAdd(payload)}
      />

      <BatchImportModal
        open={batchImportOpen}
        existingUrls={existingUrlSet}
        defaultExpiryDays={settings.defaultExpiryDays}
        onClose={() => setBatchImportOpen(false)}
        onConfirmImport={handleBatchImportConfirm}
      />

      <CloudSyncModal
        open={cloudSyncOpen}
        settings={settings}
        providerStatus={providerStatus}
        isSyncing={isSyncing}
        onClose={() => setCloudSyncOpen(false)}
        onSaveSettings={handleSaveSettings}
        onGistConnectAndSync={handleGistConnectAndSync}
        onGistDisconnect={handleGistDisconnect}
        onSupabaseOAuth={handleSupabaseOAuth}
        onSupabaseMagicLink={handleSupabaseMagicLink}
        onSupabaseSignOut={handleSupabaseSignOut}
        onGoogleConnectAndSync={handleGoogleConnectAndSync}
        onGoogleDisconnect={handleGoogleDisconnect}
        onSyncNow={(provider) => runProviderSync(provider, { silent: false })}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onNotify={notify}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onNotify={notify}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
