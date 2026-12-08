import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Film,
  Globe,
  Instagram,
  Link2,
  Plus,
  StickyNote,
  Tag,
  X,
  Youtube,
} from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { DAY_MS } from '../utils/expiry';
import { parseQuickAddInput } from '../utils/urlParser';

export interface CreateItemPayload {
  mode: 'link' | 'note';
  urlInput: string;
  title: string;
  tags: string[];
  dueAt: number; // 0 = permanent, > 0 = timestamp
  contentMd: string;
}

interface AddItemModalProps {
  open: boolean;
  defaultExpiryDays: number;
  allKnownTags: string[];
  fallbackNotice?: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateItemPayload) => void;
}

type ExpiryOption = 'default' | '14d' | 'permanent' | 'custom';

export function AddItemModal({
  open,
  defaultExpiryDays,
  allKnownTags,
  fallbackNotice,
  onClose,
  onSubmit,
}: AddItemModalProps) {
  const [mode, setMode] = useState<'link' | 'note'>('link');
  const [urlInput, setUrlInput] = useState('');
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [expiryOption, setExpiryOption] = useState<ExpiryOption>('default');
  const [customDate, setCustomDate] = useState('');
  const [contentMd, setContentMd] = useState('');

  const dialogRef = useRef<HTMLDivElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const noteTitleRef = useRef<HTMLInputElement>(null);

  const headingId = useId();
  const urlId = useId();
  const titleId = useId();
  const tagId = useId();
  const contentId = useId();
  const customDateId = useId();

  useDialogA11y(open, dialogRef, onClose, urlInputRef);

  useEffect(() => {
    if (open) {
      setMode('link');
      setUrlInput('');
      setTitle('');
      setTags([]);
      setTagInput('');
      setExpiryOption('default');
      setCustomDate('');
      setContentMd('');
    }
  }, [open]);

  const parsedLink = useMemo(() => {
    if (mode !== 'link' || !urlInput.trim()) return null;
    return parseQuickAddInput(urlInput);
  }, [mode, urlInput]);

  const suggestedTags = useMemo(
    () =>
      allKnownTags
        .filter((t) => !tags.includes(t))
        .filter((t) => !tagInput.trim() || t.toLowerCase().includes(tagInput.trim().toLowerCase()))
        .slice(0, 6),
    [allKnownTags, tags, tagInput]
  );

  if (!open) return null;

  const handleAddTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#/, '');
    if (!cleaned || tags.includes(cleaned)) {
      setTagInput('');
      return;
    }
    setTags((prev) => [...prev, cleaned]);
    setTagInput('');
  };

  const canSubmit =
    mode === 'link' ? Boolean(urlInput.trim()) : Boolean(title.trim() || contentMd.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const now = Date.now();
    let dueAt = defaultExpiryDays > 0 ? now + defaultExpiryDays * DAY_MS : 0;
    if (expiryOption === '14d') {
      dueAt = now + 14 * DAY_MS;
    } else if (expiryOption === 'permanent') {
      dueAt = 0;
    } else if (expiryOption === 'custom' && customDate) {
      const picked = new Date(`${customDate}T23:59:59`).getTime();
      if (Number.isFinite(picked)) dueAt = picked;
    }

    // Include any un-committed tag currently typed in tagInput
    const finalTags = [...tags];
    const pendingTag = tagInput.trim().replace(/^#/, '');
    if (pendingTag && !finalTags.includes(pendingTag)) {
      finalTags.push(pendingTag);
    }

    onSubmit({
      mode,
      urlInput: urlInput.trim(),
      title: title.trim(),
      tags: finalTags,
      dueAt,
      contentMd,
    });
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
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)]"
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 id={headingId} className="text-balance text-sm font-semibold">
            新增項目
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="overscroll-contain flex-1 space-y-4 overflow-y-auto p-5">
            {fallbackNotice && (
              <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-xs text-[var(--warning)]">
                {fallbackNotice}
              </div>
            )}

            {/* Mode Switcher: Link vs Pure Note */}
            <div
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
              role="group"
              aria-label="項目類型"
            >
              <button
                type="button"
                aria-pressed={mode === 'link'}
                onClick={() => {
                  setMode('link');
                  requestAnimationFrame(() => urlInputRef.current?.focus());
                }}
                className={`flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'link'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                連結（YT / IG / FB / 文章）
              </button>
              <button
                type="button"
                aria-pressed={mode === 'note'}
                onClick={() => {
                  setMode('note');
                  requestAnimationFrame(() => noteTitleRef.current?.focus());
                }}
                className={`flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'note'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                純筆記（Markdown）
              </button>
            </div>

            {/* URL Field (Link Mode) */}
            {mode === 'link' && (
              <div className="space-y-1.5">
                <label htmlFor={urlId} className="block text-xs font-medium text-[var(--text-primary)]">
                  網址 <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  id={urlId}
                  ref={urlInputRef}
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="貼上 YouTube、Instagram、FB Reels 或文章網址…"
                  className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
                />

                {parsedLink && (
                  <div className="flex items-start gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs">
                    {parsedLink.type === 'youtube' && (
                      <Youtube className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#dc2626]" aria-hidden="true" />
                    )}
                    {parsedLink.type === 'instagram' && (
                      <Instagram className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#db2777]" aria-hidden="true" />
                    )}
                    {parsedLink.type === 'facebook' && (
                      <Film className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1877f2]" aria-hidden="true" />
                    )}
                    {parsedLink.type === 'article' && (
                      <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    )}
                    {parsedLink.type === 'note' && (
                      <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-[var(--text-primary)]">
                        {parsedLink.type === 'youtube'
                          ? '偵測為 YouTube 影片（留空標題將自動補抓片名）'
                          : parsedLink.type === 'instagram'
                            ? '偵測為 Instagram 內容'
                            : parsedLink.type === 'facebook'
                              ? '偵測為 Facebook / Reels'
                              : parsedLink.type === 'article'
                                ? `偵測為網頁文章 · ${parsedLink.domain}`
                                : '未偵測到網址，將以純筆記儲存'}
                      </p>
                      {parsedLink.url && (
                        <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                          {parsedLink.url}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Title Field */}
            <div className="space-y-1.5">
              <label htmlFor={titleId} className="block text-xs font-medium text-[var(--text-primary)]">
                標題{' '}
                <span className="font-normal text-[var(--text-muted)]">
                  {mode === 'link' ? '（選填，留空將自動帶入）' : '（選填，留空取內文前 40 字）'}
                </span>
              </label>
              <input
                id={titleId}
                ref={noteTitleRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={mode === 'link' ? '自訂顯示標題…' : '輸入筆記標題…'}
                className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
              />
            </div>

            {/* Tags Field */}
            <div className="space-y-1.5">
              <label htmlFor={tagId} className="block text-xs font-medium text-[var(--text-primary)]">
                標籤
              </label>
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
                <Tag className="ml-1 h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" aria-hidden="true" />
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)]"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      aria-label={`移除標籤 ${tag}`}
                      className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  id={tagId}
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag(tagInput);
                    }
                  }}
                  placeholder="輸入後按 Enter 加入…"
                  className="h-7 min-w-[130px] flex-1 bg-transparent px-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddTag(tagInput)}
                  aria-label="加入標籤"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {suggestedTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] text-[var(--text-faint)]">常用：</span>
                  {suggestedTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleAddTag(tag)}
                      className="rounded-md border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      +{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Expiry Selector */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                提醒期限（逾期僅以紅色樣式標示，不刪除）
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  {
                    id: 'default' as ExpiryOption,
                    label: defaultExpiryDays > 0 ? `預設（${defaultExpiryDays} 天）` : '預設（常駐）',
                  },
                  { id: '14d' as ExpiryOption, label: '14 天' },
                  { id: 'permanent' as ExpiryOption, label: '放入珍藏（常駐）' },
                  { id: 'custom' as ExpiryOption, label: '自訂日期' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={expiryOption === opt.id}
                    onClick={() => setExpiryOption(opt.id)}
                    className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      expiryOption === opt.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}

                {expiryOption === 'custom' && (
                  <label htmlFor={customDateId} className="relative inline-flex items-center">
                    <span className="sr-only">選擇自訂到期日</span>
                    <Calendar
                      className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-faint)]"
                      aria-hidden="true"
                    />
                    <input
                      id={customDateId}
                      type="date"
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      className="tabular-nums h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-8 pr-2.5 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Markdown Notes Field */}
            <div className="space-y-1.5">
              <label htmlFor={contentId} className="block text-xs font-medium text-[var(--text-primary)]">
                Markdown 筆記內容{' '}
                {mode === 'note' ? (
                  <span className="text-[var(--danger)]">*</span>
                ) : (
                  <span className="font-normal text-[var(--text-muted)]">（選填）</span>
                )}
              </label>
              <textarea
                id={contentId}
                rows={mode === 'note' ? 6 : 3}
                value={contentMd}
                onChange={(e) => setContentMd(e.target.value)}
                placeholder={
                  mode === 'note'
                    ? '輸入純文字或 Markdown 筆記內容（支援標題、條列、待辦 - [ ]）…'
                    : '可先記錄想看的原因或初步重點（選填）…'
                }
                className="w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
              />
            </div>
          </div>

          {/* Footer — Secondary Left, Primary Right */}
          <div className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-5 py-3.5">
            <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
              提示：任意處按 <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 font-mono text-[10px]">Ctrl/⌘+V</kbd> 也可直接快速加入
            </span>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="h-9 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                加入列表
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
