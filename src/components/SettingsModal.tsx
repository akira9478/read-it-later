import { useEffect, useState } from 'react';
import {
  Cloud,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  RefreshCw,
  Settings,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">系統設定與 Google 試算表同步</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="關閉設定"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="space-y-6 overflow-y-auto p-5">
          {/* 1. General Digest Preferences */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              偏好設定
            </h3>
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  預設資訊保鮮期（天）
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={defaultExpiryDays}
                    onChange={(e) => setDefaultExpiryDays(Number(e.target.value))}
                    className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-400 focus:outline-none"
                  />
                  <span className="text-xs text-slate-500">設為 0 表示預設常駐</span>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  NotebookLM 固定連結
                </label>
                <input
                  type="url"
                  value={notebookLmUrl}
                  onChange={(e) => setNotebookLmUrl(e.target.value)}
                  placeholder="https://notebooklm.google.com/"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 2. Google Sheets Sync */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Cloud className="h-3.5 w-3.5" />
                Google 試算表雙向同步（多使用者各自獨立）
              </h3>
              {isGoogleSignedIn ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  已授權連線
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                  僅本機離線模式
                </span>
              )}
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Google OAuth 2.0 Client ID
                </label>
                <input
                  type="text"
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                  申請最小權限 <code className="rounded bg-slate-200/70 px-1">drive.file</code>，僅存取本程式建立的{' '}
                  <code className="rounded bg-slate-200/70 px-1">Digest_Inbox_DB</code> 試算表。請於 Google Cloud Console 啟用
                  <strong> Google Sheets API</strong> 與 <strong>Google Drive API</strong>，並將已授權 JavaScript 來源設為：
                  <code className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700">
                    {currentOrigin}
                  </code>
                </p>
              </div>

              {settings.spreadsheetId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-700">已綁定試算表：Digest_Inbox_DB</p>
                    <p className="truncate font-mono text-[11px] text-slate-400">
                      ID: {settings.spreadsheetId}
                    </p>
                  </div>
                  <a
                    href={
                      settings.spreadsheetUrl ||
                      `https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}/edit`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                  >
                    開啟試算表
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!isGoogleSignedIn ? (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={async () => {
                      await handleSave();
                      await onGoogleConnect();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    登入 Google 並建立 / 同步試算表
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={onGoogleSyncNow}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      立即雙向同步
                    </button>
                    <button
                      type="button"
                      onClick={onGoogleDisconnect}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      中斷連線
                    </button>
                  </>
                )}

                {settings.lastSyncedAt > 0 && (
                  <span className="text-[11px] text-slate-400">
                    上次同步：{new Date(settings.lastSyncedAt).toLocaleString('zh-TW')}
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* 3. Mobile Quick Add & Bookmarklet */}
          <section className="space-y-3">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Smartphone className="h-3.5 w-3.5" />
              iOS 捷徑 / 書籤小工具快速入庫
            </h3>
            <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-xs">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <code className="truncate font-mono text-[11px] text-slate-600">
                  {shortcutTemplate}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(shortcutTemplate);
                    onNotify(ok ? '已複製快速入庫網址格式' : '複製失敗', ok ? 'success' : 'warning');
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3 w-3" />
                  複製網址格式
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500">
                  可將右側按鈕拖曳至書籤列，或在手機建立 iOS 捷徑「打開 URL」並將分享網址 URL 編碼後接在{' '}
                  <code>?add=</code> 後方。
                </p>
                <a
                  href={bookmarkletCode}
                  onClick={(e) => {
                    e.preventDefault();
                    void copyToClipboard(bookmarkletCode).then(() =>
                      onNotify('已複製書籤小工具程式碼，可貼到書籤網址欄', 'info')
                    );
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  + 收入 Digest Inbox（拖曳或點擊複製）
                </a>
              </div>
            </div>
          </section>

          {/* 4. Local Backup */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              本機資料備份（JSON）
            </h3>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                匯出全部資料 (JSON)
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5" />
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
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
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
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? '儲存中…' : '儲存設定'}
          </button>
        </div>
      </div>
    </div>
  );
}
