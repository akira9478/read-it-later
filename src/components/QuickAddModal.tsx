import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Globe, Instagram, Link2, StickyNote, X, Youtube } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { parseQuickAddInput } from '../utils/urlParser';

interface QuickAddModalProps {
  open: boolean;
  initialText?: string;
  onClose: () => void;
  onSubmit: (rawText: string) => void;
}

export function QuickAddModal({ open, initialText = '', onClose, onSubmit }: QuickAddModalProps) {
  const [text, setText] = useState(initialText);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const headingId = useId();
  const textareaId = useId();

  useDialogA11y(open, dialogRef, onClose, inputRef);

  useEffect(() => {
    if (open) {
      setText(initialText);
    }
  }, [open, initialText]);

  const preview = useMemo(() => {
    if (!text.trim()) return null;
    return parseQuickAddInput(text);
  }, [text]);

  if (!open) return null;

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    setText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="overscroll-contain w-full max-w-lg overflow-hidden rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)]"
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <h2 id={headingId} className="text-balance text-sm font-semibold tracking-[-0.01em]">
              新增連結或筆記
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <label htmlFor={textareaId} className="sr-only">
            貼上網址或輸入筆記內容
          </label>
          <textarea
            id={textareaId}
            ref={inputRef}
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !text.includes('\n'))) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="貼上 YouTube / Instagram / 文章網址（含 IG 文案也相容），或直接輸入純筆記…"
            className="w-full resize-none rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
          />

          {preview && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3.5 py-2.5 text-xs">
              {preview.type === 'youtube' && (
                <Youtube className="mt-0.5 h-4 w-4 shrink-0 text-[#e5484d]" aria-hidden="true" />
              )}
              {preview.type === 'instagram' && (
                <Instagram className="mt-0.5 h-4 w-4 shrink-0 text-[#e1306c]" aria-hidden="true" />
              )}
              {preview.type === 'article' && (
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
              )}
              {preview.type === 'note' && (
                <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-medium text-[var(--text-primary)]">
                  {preview.type === 'youtube'
                    ? 'YouTube 影片（入庫後自動背景補抓片名）'
                    : preview.type === 'instagram'
                      ? 'Instagram 貼文 / Reels'
                      : preview.type === 'article'
                        ? `網頁文章 · ${preview.domain}`
                        : '純文字筆記'}
                </p>
                {preview.url && (
                  <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                    {preview.url}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-[var(--text-muted)]">
              任意處按{' '}
              <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                Ctrl / ⌘ + V
              </kbd>{' '}
              即可直接入庫
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-[var(--border-hairline)] bg-transparent px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!text.trim()}
                className="h-9 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition-colors hover:bg-[var(--cta-bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                加入列表
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
