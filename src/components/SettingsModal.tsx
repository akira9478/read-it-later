import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Cloud,
  Copy,
  Download,
  LogOut,
  RefreshCw,
  Settings,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { AppSettings } from '../types';
import { copyToClipboard } from '../utils/aiShortcuts';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  isGoogleSignedIn: boolean;
  isSyncing: boolean;
  onClose: () => void;
  onSaveSettings: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<void>;
  onGoogleConnect: () => Promise<void>;
  onGoogleSyncNow: () => Promise<void>;
  onGoogleDisconnect: () => void;
  onExportJson: () => Promise<void>;
  onImportJson: (file: File) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function SettingsModal({
  open,
  settings,
  isGoogleSignedIn,
  isSyncing,
  onClose,
  onSaveSettings,
  onGoogleConnect,
  onGoogleSyncNow,
  onGoogleDisconnect,
  onExportJson,
  onImportJson,
  onNotify,
}: SettingsModalProps) {
  const [defaultExpiryDays, setDefaultExpiryDays] = useState(settings.defaultExpiryDays);
  const [notebookLmUrl, setNotebookLmUrl] = useState(settings.notebookLmUrl);
  const [googleClientId, setGoogleClientId] = useState(settings.googleClientId);
  const [saving, setSaving] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const expiryDaysId = useId();
  const notebookLmId = useId();
  const clientIdInputId = useId();

  useDialogA11y(open, dialogRef, onClose);

  useEffect(() => {
    if (open) {
      setDefaultExpiryDays(settings.defaultExpiryDays);
      setNotebookLmUrl(settings.notebookLmUrl);
      setGoogleClientId(settings.googleClientId);
    }
  }, [open, settings]);

  if (!open) return null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const currentBaseUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const shortcutTemplate = `${currentBaseUrl}?add={encoded_url}`;
  const bookmarkletCode = `javascript:(function(){location.href='${currentBaseUrl}?add='+encodeURIComponent(location.href);})();`;

  const handleSave = async () => {
    setSaving(true);
    await onSaveSettings({
      defaultExpiryDays: Math.max(0, Math.min(365, Number(defaultExpiryDays) || 0)),
      notebookLmUrl: notebookLmUrl.trim() || 'https://notebooklm.google.com/',
      googleClientId: googleClientId.trim(),
    });
    setSaving(false);
    onNotify('設定已儲存至本機 IndexedDB', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)]"
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <h2 id={headingId} className="text-balance text-sm font-semibold tracking-[-0.01em]">
              系統設定與 Google 試算表同步
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉設定"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body with overscroll-contain */}
        <div className="overscroll-contain divide-y divide-[var(--border-hairline)] overflow-y-auto px-6">
          {/* 1. Digest Preferences */}
          <section className="space-y-4 py-5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                消化偏好
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor={expiryDaysId}
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  預設資訊保鮮期（天）
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    id={expiryDaysId}
                    type="number"
                    min={0}
                    max={365}
                    value={defaultExpiryDays}
                    onChange={(e) => setDefaultExpiryDays(Number(e.target.value))}
                    className="tabular-nums h-9 w-24 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3 text-sm text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                  />
                  <span className="text-xs text-[var(--text-muted)]">設為 0 表示預設常駐</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={notebookLmId}
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  NotebookLM 固定連結
                </label>
                <input
                  id={notebookLmId}
                  type="url"
                  value={notebookLmUrl}
                  onChange={(e) => setNotebookLmUrl(e.target.value)}
                  placeholder="https://notebooklm.google.com/"
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                />
              </div>
            </div>
          </section>

          {/* 2. Google Sheets Two-Way Sync */}
          <section className="space-y-4 py-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                Google 試算表雙向同步
              </h3>
              {isGoogleSignedIn ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--success-border)] bg-[var(--success-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--success)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" aria-hidden="true" />
                  已授權連線
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                  本機離線模式
                </span>
              )}
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor={clientIdInputId}
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Google OAuth 2.0 Client ID
                </label>
                <input
                  id={clientIdInputId}
                  type="text"
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                />
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  採用最小權限 <code className="rounded bg-[var(--bg-subtle)] px-1 py-0.5">drive.file</code>，僅能存取本程式建立的{' '}
                  <code className="rounded bg-[var(--bg-subtle)] px-1 py-0.5">Digest_Inbox_DB</code>。請於 Google Cloud Console 啟用{' '}
                  <strong className="font-medium text-[var(--text-primary)]">Google Sheets API</strong> 與{' '}
                  <strong className="font-medium text-[var(--text-primary)]">Google Drive API</strong>，並將已授權 JavaScript 來源設為{' '}
                  <code className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[var(--accent)]">
                    {currentOrigin}
                  </code>
                </p>
              </div>

              {settings.spreadsheetId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)]">
                      已綁定試算表：Digest_Inbox_DB
                    </p>
                    <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                      {settings.spreadsheetId}
                    </p>
                  </div>
                  <a
                    href={
                      settings.spreadsheetUrl ||
                      `https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}/edit`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    開啟試算表
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!isGoogleSignedIn ? (
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={async () => {
                        await handleSave();
                        await onGoogleConnect();
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    >
                      <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                      登入 Google 並建立 / 同步試算表
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={onGoogleSyncNow}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      立即雙向同步
                    </button>
                  )}

                  {settings.lastSyncedAt > 0 && (
                    <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                      上次同步：{new Date(settings.lastSyncedAt).toLocaleString('zh-TW')}
                    </span>
                  )}
                </div>

                {/* Destructive disconnect separated on the opposite end */}
                {isGoogleSignedIn && (
                  <button
                    type="button"
                    onClick={onGoogleDisconnect}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 text-xs font-medium text-[var(--danger)] transition-opacity hover:opacity-90"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    中斷連線
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 3. Mobile Shortcut & Bookmarklet */}
          <section className="space-y-3 py-5">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              手機捷徑與書籤小工具
            </h3>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3.5 py-2">
              <code className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
                {shortcutTemplate}
              </code>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(shortcutTemplate);
                  onNotify(ok ? '已複製快速入庫網址格式' : '複製失敗', ok ? 'success' : 'warning');
                }}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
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
                className="inline-flex h-7 shrink-0 items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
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
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-transparent px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                匯出全部資料
              </button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-transparent px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]">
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

        {/* Footer — Primary action bottom-right, secondary to its left */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/35 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-[var(--border-hairline)] bg-transparent px-4 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            關閉
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              await handleSave();
              onClose();
            }}
            className="h-9 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition-colors hover:bg-[var(--cta-bg-hover)] disabled:opacity-50"
          >
            {saving ? '儲存中…' : '儲存設定'}
          </button>
        </div>
      </div>
    </div>
  );
}
