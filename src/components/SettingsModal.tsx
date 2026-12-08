import { useEffect, useId, useRef, useState } from 'react';
import { Copy, Settings, Smartphone, X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { AppSettings } from '../types';
import { copyToClipboard } from '../utils/aiShortcuts';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSaveSettings: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onSaveSettings,
  onNotify,
}: SettingsModalProps) {
  const [defaultExpiryDays, setDefaultExpiryDays] = useState(settings.defaultExpiryDays);
  const [notebookLmUrl, setNotebookLmUrl] = useState(
    settings.notebookLmUrl === 'https://notebooklm.google.com/' ? '' : settings.notebookLmUrl
  );
  const [saving, setSaving] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const expiryDaysId = useId();
  const notebookLmId = useId();

  useDialogA11y(open, dialogRef, onClose);

  useEffect(() => {
    if (open) {
      setDefaultExpiryDays(settings.defaultExpiryDays);
      setNotebookLmUrl(
        settings.notebookLmUrl === 'https://notebooklm.google.com/' ? '' : settings.notebookLmUrl
      );
    }
  }, [open, settings]);

  if (!open) return null;

  const currentBaseUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const shortcutTemplate = `${currentBaseUrl}?add={encoded_url}`;
  const bookmarkletCode = `javascript:(function(){location.href='${currentBaseUrl}?add='+encodeURIComponent(location.href);})();`;

  const handleSave = async () => {
    setSaving(true);
    await onSaveSettings({
      defaultExpiryDays: Math.max(0, Math.min(365, Number(defaultExpiryDays) || 0)),
      notebookLmUrl: notebookLmUrl.trim() || 'https://notebooklm.google.com/',
    });
    setSaving(false);
    onNotify('系統設定已儲存', 'success');
    onClose();
  };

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
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)]"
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
            aria-label="關閉系統設定"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="overscroll-contain divide-y divide-[var(--border-hairline)] overflow-y-auto px-6">
          {/* 1. General Preferences */}
          <section className="space-y-4 py-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              一般偏好
            </h3>

            <div className="space-y-4">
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
                  <span className="text-xs text-[var(--text-muted)]">設為 0 表示預設常駐不變紅</span>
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
                  placeholder="留空則直接開啟 NotebookLM 首頁"
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
                />
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  非必填。僅當您習慣將全部連結集中丟進同一本筆記本時才需填寫。
                </p>
              </div>
            </div>
          </section>

          {/* 2. Mobile Quick Add (Android PWA Share Target & iOS Shortcut) */}
          <section className="space-y-3 py-5">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              手機快速加入（Android / iOS）
            </h3>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                Android 用戶推薦：免設捷徑，直接安裝 PWA
              </p>
              <p className="mt-1">
                在 Android Chrome 開啟本頁後，點右上選單 →「<strong>安裝應用程式 / 加到主畫面</strong>」。安裝後系統會自動把 Read-it-later 註冊進原生「<strong>分享</strong>」選單，在 YouTube / IG / FB / 瀏覽器按分享即可一鍵加入！
              </p>
            </div>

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
                iOS 捷徑、Android Tasker / HTTP Shortcuts 或桌機書籤列皆可使用上方 <code>?add=</code> 網址。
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
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            取消
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-9 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-bg-hover)] disabled:opacity-50"
          >
            {saving ? '儲存中…' : '儲存設定'}
          </button>
        </div>
      </div>
    </div>
  );
}
