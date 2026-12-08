import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Cloud,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Github,
  HelpCircle,
  LogOut,
  RefreshCw,
  Settings,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { GITHUB_CREATE_TOKEN_URL } from '../services/gistSync';
import { SUPABASE_SETUP_SQL } from '../services/supabaseSync';
import type { AppSettings, SyncProvider } from '../types';
import { copyToClipboard } from '../utils/aiShortcuts';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  providerStatus: {
    gist: boolean;
    supabase: boolean;
    google: boolean;
  };
  isSyncing: boolean;
  onClose: () => void;
  onSaveSettings: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<void>;
  onGistConnectAndSync: (token: string) => Promise<void>;
  onGistDisconnect: () => Promise<void>;
  onSupabaseSignIn: (url: string, anonKey: string, email: string, password: string) => Promise<void>;
  onSupabaseSignUp: (url: string, anonKey: string, email: string, password: string) => Promise<void>;
  onSupabaseSignOut: () => Promise<void>;
  onGoogleConnectAndSync: (clientId: string) => Promise<void>;
  onGoogleDisconnect: () => void;
  onSyncNow: (provider: SyncProvider) => Promise<void>;
  onExportJson: () => Promise<void>;
  onImportJson: (file: File) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function SettingsModal({
  open,
  settings,
  providerStatus,
  isSyncing,
  onClose,
  onSaveSettings,
  onGistConnectAndSync,
  onGistDisconnect,
  onSupabaseSignIn,
  onSupabaseSignUp,
  onSupabaseSignOut,
  onGoogleConnectAndSync,
  onGoogleDisconnect,
  onSyncNow,
  onExportJson,
  onImportJson,
  onNotify,
}: SettingsModalProps) {
  const [defaultExpiryDays, setDefaultExpiryDays] = useState(settings.defaultExpiryDays);
  const [notebookLmUrl, setNotebookLmUrl] = useState(
    settings.notebookLmUrl === 'https://notebooklm.google.com/' ? '' : settings.notebookLmUrl
  );
  const [syncProvider, setSyncProvider] = useState<SyncProvider>(settings.syncProvider);
  const [autoSync, setAutoSync] = useState(settings.autoSync);

  // GitHub Gist state
  const [githubToken, setGithubToken] = useState(settings.githubToken);
  const [showGistToken, setShowGistToken] = useState(false);

  // Supabase state
  const [supabaseUrl, setSupabaseUrl] = useState(settings.supabaseUrl);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(settings.supabaseAnonKey);
  const [showSupabaseKey, setShowSupabaseKey] = useState(false);
  const [sbEmail, setSbEmail] = useState(settings.supabaseEmail);
  const [sbPassword, setSbPassword] = useState('');

  // Google Sheets state
  const [googleClientId, setGoogleClientId] = useState(settings.googleClientId);

  const [showGuide, setShowGuide] = useState(false);
  const [saving, setSaving] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const expiryDaysId = useId();
  const notebookLmId = useId();
  const autoSyncId = useId();
  const gistTokenId = useId();
  const sbUrlId = useId();
  const sbKeyId = useId();
  const sbEmailId = useId();
  const sbPassId = useId();
  const googleClientIdInput = useId();

  useDialogA11y(open, dialogRef, onClose);

  useEffect(() => {
    if (open) {
      setDefaultExpiryDays(settings.defaultExpiryDays);
      setNotebookLmUrl(
        settings.notebookLmUrl === 'https://notebooklm.google.com/' ? '' : settings.notebookLmUrl
      );
      setSyncProvider(settings.syncProvider);
      setAutoSync(settings.autoSync);
      setGithubToken(settings.githubToken);
      setSupabaseUrl(settings.supabaseUrl);
      setSupabaseAnonKey(settings.supabaseAnonKey);
      setSbEmail(settings.supabaseEmail);
      setSbPassword('');
      setGoogleClientId(settings.googleClientId);
      setShowGistToken(false);
      setShowSupabaseKey(false);
      setShowGuide(false);
    }
  }, [open, settings]);

  if (!open) return null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const currentBaseUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const shortcutTemplate = `${currentBaseUrl}?add={encoded_url}`;
  const bookmarkletCode = `javascript:(function(){location.href='${currentBaseUrl}?add='+encodeURIComponent(location.href);})();`;

  const buildSettingsPatch = (): Partial<Omit<AppSettings, 'id'>> => ({
    defaultExpiryDays: Math.max(0, Math.min(365, Number(defaultExpiryDays) || 0)),
    notebookLmUrl: notebookLmUrl.trim() || 'https://notebooklm.google.com/',
    syncProvider,
    autoSync,
    githubToken: githubToken.trim(),
    supabaseUrl: supabaseUrl.trim().replace(/\/+$/, ''),
    supabaseAnonKey: supabaseAnonKey.trim(),
    googleClientId: googleClientId.trim(),
  });

  const handleSave = async (silent = false) => {
    setSaving(true);
    await onSaveSettings(buildSettingsPatch());
    setSaving(false);
    if (!silent) {
      onNotify('設定已儲存至本機 IndexedDB', 'success');
    }
  };

  const providerTabs: Array<{
    id: SyncProvider;
    label: string;
    icon: typeof Github;
    connected: boolean;
  }> = [
    { id: 'gist', label: 'GitHub Gist', icon: Github, connected: providerStatus.gist },
    { id: 'supabase', label: 'Supabase', icon: Database, connected: providerStatus.supabase },
    { id: 'google', label: 'Google Sheets', icon: FileSpreadsheet, connected: providerStatus.google },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)]"
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <h2 id={headingId} className="text-balance text-sm font-semibold">
              系統設定
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉設定"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overscroll-contain divide-y divide-[var(--border-hairline)] overflow-y-auto px-6">
          {/* 1. General Preferences */}
          <section className="space-y-4 py-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              一般偏好
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor={expiryDaysId}
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  預設提醒天數（天）
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    id={expiryDaysId}
                    type="number"
                    min={0}
                    max={365}
                    value={defaultExpiryDays}
                    onChange={(e) => setDefaultExpiryDays(Number(e.target.value))}
                    className="tabular-nums h-9 w-24 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--border-strong)]"
                  />
                  <span className="text-xs text-[var(--text-muted)]">0 = 預設常駐不變紅</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={notebookLmId}
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  NotebookLM 指定筆記本連結{' '}
                  <span className="font-normal text-[var(--text-muted)]">（選填）</span>
                </label>
                <input
                  id={notebookLmId}
                  type="url"
                  value={notebookLmUrl}
                  onChange={(e) => setNotebookLmUrl(e.target.value)}
                  placeholder="留空則直接開 NotebookLM 首頁"
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
                />
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  非必填。僅當您習慣把全部連結集中丟進同一本筆記本時才需填寫。
                </p>
              </div>
            </div>
          </section>

          {/* 2. Unified Multi-Provider Cloud Sync */}
          <section className="space-y-4 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                雲端雙向同步（可自由選擇同步機制）
              </h3>
              {settings.lastSyncedAt > 0 && (
                <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                  上次同步：{new Date(settings.lastSyncedAt).toLocaleString('zh-TW')}
                </span>
              )}
            </div>

            {/* Provider Segmented Tabs */}
            <div
              className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
              role="tablist"
              aria-label="選擇雲端同步服務"
            >
              {providerTabs.map((tab) => {
                const Icon = tab.icon;
                const active = syncProvider === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSyncProvider(tab.id);
                      setShowGuide(false);
                    }}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{tab.label}</span>
                    {tab.connected && (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]"
                        title="已連線"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab Panel A: GitHub Gist */}
            {syncProvider === 'gist' && (
              <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)]/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={gistTokenId}
                    className="text-xs font-medium text-[var(--text-primary)]"
                  >
                    GitHub Personal Access Token（僅需 <code className="rounded bg-[var(--bg-subtle)] px-1">gist</code> 權限）
                  </label>
                  <div className="flex items-center gap-3">
                    <a
                      href={GITHUB_CREATE_TOKEN_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      前往 GitHub 一鍵產生
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowGuide((v) => !v)}
                      aria-expanded={showGuide}
                      className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      說明
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${showGuide ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <input
                    id={gistTokenId}
                    type={showGistToken ? 'text' : 'password'}
                    value={githubToken}
                    onChange={(e) => setGithubToken(e.target.value)}
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxx 或 github_pat_..."
                    autoComplete="off"
                    className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-3 pr-10 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGistToken((v) => !v)}
                    aria-label={showGistToken ? '隱藏 Token' : '顯示 Token'}
                    className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                  >
                    {showGistToken ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {showGuide && (
                  <ol className="list-decimal space-y-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 pl-7 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <li>點上方「前往 GitHub 一鍵產生」（已自動勾選 <code>gist</code>），按 Generate token 並複製。</li>
                    <li>貼回此欄位按「連線並同步」，系統會在您自己的 GitHub 建立私密 Gist（<code>read-it-later-db.json</code>）。</li>
                    <li>換裝置時貼同一組 Token 即可自動尋找該私密 Gist 並雙向合併，完全各自獨立儲存。</li>
                  </ol>
                )}

                {settings.gistId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
                    <span className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                      {settings.githubUsername ? `@${settings.githubUsername} · ` : ''}
                      Gist ID: {settings.gistId}
                    </span>
                    <a
                      href={settings.gistUrl || `https://gist.github.com/${settings.gistId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                    >
                      檢視 Gist
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSyncing || !githubToken.trim()}
                    onClick={async () => {
                      await handleSave(true);
                      if (providerStatus.gist && githubToken.trim() === settings.githubToken) {
                        await onSyncNow('gist');
                      } else {
                        await onGistConnectAndSync(githubToken.trim());
                      }
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {providerStatus.gist ? '立即同步 Gist' : '連線並同步 Gist'}
                  </button>

                  {providerStatus.gist && (
                    <button
                      type="button"
                      onClick={async () => {
                        setGithubToken('');
                        await onGistDisconnect();
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 text-xs font-medium text-[var(--danger)] hover:opacity-90"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      中斷連線
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Tab Panel B: Supabase */}
            {syncProvider === 'supabase' && (
              <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)]/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    Supabase 雲端資料庫（支援多使用者各自註冊登入與 RLS 資料隔離）
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowGuide((v) => !v)}
                    aria-expanded={showGuide}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    建表 SQL 與設定教學
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${showGuide ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor={sbUrlId} className="block text-[11px] font-medium text-[var(--text-secondary)]">
                      Project URL
                    </label>
                    <input
                      id={sbUrlId}
                      type="url"
                      value={supabaseUrl}
                      onChange={(e) => setSupabaseUrl(e.target.value)}
                      placeholder="https://xxxxx.supabase.co"
                      className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={sbKeyId} className="block text-[11px] font-medium text-[var(--text-secondary)]">
                      Publishable / Anon Key
                    </label>
                    <div className="relative">
                      <input
                        id={sbKeyId}
                        type={showSupabaseKey ? 'text' : 'password'}
                        value={supabaseAnonKey}
                        onChange={(e) => setSupabaseAnonKey(e.target.value)}
                        placeholder="eyJhbGci... 或 sb_publishable_..."
                        autoComplete="off"
                        className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-3 pr-9 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSupabaseKey((v) => !v)}
                        aria-label={showSupabaseKey ? '隱藏 Key' : '顯示 Key'}
                        className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                      >
                        {showSupabaseKey ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {showGuide && (
                  <div className="space-y-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <ol className="list-decimal space-y-1 pl-4">
                      <li>前往 <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline">Supabase Dashboard</a> 建立免費專案。</li>
                      <li>在 <strong>Project Settings → API</strong> 複製 <strong>Project URL</strong> 與 <strong>Anon / Publishable Key</strong> 貼回上方（也可設於 GitHub Repo Variables <code>VITE_SUPABASE_URL</code> / <code>VITE_SUPABASE_ANON_KEY</code>）。</li>
                      <li>在 <strong>SQL Editor</strong> 貼上並執行下方建表與 RLS 權限 SQL（確保每位登入者只看得到自己的資料）：</li>
                    </ol>
                    <div className="relative">
                      <pre className="max-h-36 overflow-auto rounded-lg bg-[#090c12] p-2.5 font-mono text-[11px] leading-snug text-[#e2e8f0]">
                        {SUPABASE_SETUP_SQL}
                      </pre>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyToClipboard(SUPABASE_SETUP_SQL);
                          onNotify(ok ? '已複製 Supabase 建表與 RLS SQL' : '複製失敗', ok ? 'success' : 'warning');
                        }}
                        className="absolute right-2 top-2 inline-flex h-7 items-center gap-1 rounded-md bg-white/15 px-2 text-[11px] font-medium text-white hover:bg-white/25"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        複製 SQL
                      </button>
                    </div>
                  </div>
                )}

                {!providerStatus.supabase ? (
                  <div className="space-y-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                    <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      帳號登入或註冊（Email + 密碼）
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label htmlFor={sbEmailId} className="sr-only">Email</label>
                        <input
                          id={sbEmailId}
                          type="email"
                          value={sbEmail}
                          onChange={(e) => setSbEmail(e.target.value)}
                          placeholder="your@email.com"
                          className="h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
                        />
                      </div>
                      <div>
                        <label htmlFor={sbPassId} className="sr-only">密碼</label>
                        <input
                          id={sbPassId}
                          type="password"
                          value={sbPassword}
                          onChange={(e) => setSbPassword(e.target.value)}
                          placeholder="密碼（至少 6 碼）"
                          className="h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSyncing || !supabaseUrl.trim() || !supabaseAnonKey.trim() || !sbEmail.trim() || !sbPassword}
                        onClick={async () => {
                          await handleSave(true);
                          await onSupabaseSignIn(supabaseUrl.trim(), supabaseAnonKey.trim(), sbEmail.trim(), sbPassword);
                          setSbPassword('');
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-bg-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        登入並同步
                      </button>
                      <button
                        type="button"
                        disabled={isSyncing || !supabaseUrl.trim() || !supabaseAnonKey.trim() || !sbEmail.trim() || sbPassword.length < 6}
                        onClick={async () => {
                          await handleSave(true);
                          await onSupabaseSignUp(supabaseUrl.trim(), supabaseAnonKey.trim(), sbEmail.trim(), sbPassword);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        註冊新帳號
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={async () => {
                          await handleSave(true);
                          await onSyncNow('supabase');
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                        立即同步 Supabase
                      </button>
                      <span className="text-xs text-[var(--text-muted)]">
                        已登入：{settings.supabaseEmail}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSupabaseSignOut()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 text-xs font-medium text-[var(--danger)] hover:opacity-90"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      登出
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Tab Panel C: Google Sheets */}
            {syncProvider === 'google' && (
              <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)]/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={googleClientIdInput}
                    className="text-xs font-medium text-[var(--text-primary)]"
                  >
                    Google OAuth 2.0 Client ID
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowGuide((v) => !v)}
                    aria-expanded={showGuide}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    申請教學
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${showGuide ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <input
                  id={googleClientIdInput}
                  type="text"
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
                />

                {showGuide && (
                  <div className="space-y-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <ol className="list-decimal space-y-1.5 pl-4">
                      <li>前往 Google Cloud Console 建立專案，啟用 <strong>Google Sheets API</strong> 與 <strong>Google Drive API</strong>。</li>
                      <li>OAuth 同意畫面選「外部」，並在 <strong>測試使用者</strong> 加入您的 Gmail。</li>
                      <li>建立「網頁應用程式」OAuth 用戶端 ID，在「已授權的 JavaScript 來源」加入：
                        <span className="mt-1 flex items-center justify-between gap-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2 py-1">
                          <code className="truncate font-mono text-[11px] text-[var(--accent)]">{currentOrigin}</code>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyToClipboard(currentOrigin);
                              onNotify(ok ? '已複製來源網址' : '複製失敗', ok ? 'success' : 'warning');
                            }}
                            className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[11px] text-[var(--text-primary)]"
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            複製
                          </button>
                        </span>
                      </li>
                    </ol>
                  </div>
                )}

                {settings.spreadsheetId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
                    <span className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                      試算表 ID: {settings.spreadsheetId}
                    </span>
                    <a
                      href={
                        settings.spreadsheetUrl ||
                        `https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}/edit`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                    >
                      開啟試算表
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSyncing || !googleClientId.trim()}
                    onClick={async () => {
                      await handleSave(true);
                      if (providerStatus.google) {
                        await onSyncNow('google');
                      } else {
                        await onGoogleConnectAndSync(googleClientId.trim());
                      }
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {providerStatus.google ? '立即同步試算表' : '登入 Google 並同步'}
                  </button>

                  {providerStatus.google && (
                    <button
                      type="button"
                      onClick={onGoogleDisconnect}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 text-xs font-medium text-[var(--danger)] hover:opacity-90"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      中斷連線
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Shared Auto-Sync Toggle */}
            <label
              htmlFor={autoSyncId}
              className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]"
            >
              <input
                id={autoSyncId}
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
              />
              <span>資料變更後自動背景同步至目前選用的雲端服務（3 秒節流）</span>
            </label>
          </section>

          {/* 3. Mobile Shortcut & Bookmarklet */}
          <section className="space-y-3 py-5">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              手機捷徑與書籤小工具
            </h3>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3.5 py-2">
              <code className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
                {shortcutTemplate}
              </code>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(shortcutTemplate);
                  onNotify(ok ? '已複製快速加入網址格式' : '複製失敗', ok ? 'success' : 'warning');
                }}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                複製格式
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[var(--text-muted)]">
                iOS 捷徑可使用「打開 URL」並將分享連結編碼接在 <code>?add=</code> 後方。
              </p>
              <a
                href={bookmarkletCode}
                onClick={(e) => {
                  e.preventDefault();
                  void copyToClipboard(bookmarkletCode).then(() =>
                    onNotify('已複製書籤小工具程式碼，可貼到書籤網址欄', 'info')
                  );
                }}
                className="inline-flex h-7 shrink-0 items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                + 複製書籤小工具
              </a>
            </div>
          </section>

          {/* 4. Local JSON Backup */}
          <section className="space-y-3 py-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              本機備份（JSON）
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-transparent px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                匯出全部資料
              </button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-transparent px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                匯入並合併備份
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void onImportJson(file);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            關閉
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              await handleSave(false);
              onClose();
            }}
            className="h-9 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-bg-hover)] disabled:opacity-50"
          >
            {saving ? '儲存中…' : '儲存設定'}
          </button>
        </div>
      </div>
    </div>
  );
}
