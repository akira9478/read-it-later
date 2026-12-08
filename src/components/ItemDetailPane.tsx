import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  Link2,
  Maximize2,
  Minimize2,
  Plus,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { DigestItem } from '../types';
import { DAY_MS, getExpiryInfo } from '../utils/expiry';
import { MarkdownEditor } from './MarkdownEditor';
import { MediaPreview } from './MediaPreview';

interface ItemDetailPaneProps {
  item: DigestItem;
  allKnownTags: string[];
  notebookLmUrl: string;
  now: number;
  isExpandedFull: boolean;
  onToggleExpandFull: () => void;
  onClose: () => void;
  onToggleStatus: () => void;
  onExtend7Days: () => void;
  onTogglePermanent: () => void;
  onSetCustomDueAt: (dueAt: number) => void;
  onDelete: () => void;
  onUpdateTitle: (title: string) => void;
  onUpdateUrl: (url: string) => void;
  onUpdateTags: (tags: string[]) => void;
  onUpdateContent: (contentMd: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

function formatDateInputValue(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function ItemDetailPane({
  item,
  allKnownTags,
  notebookLmUrl,
  now,
  isExpandedFull,
  onToggleExpandFull,
  onClose,
  onToggleStatus,
  onExtend7Days,
  onTogglePermanent,
  onSetCustomDueAt,
  onDelete,
  onUpdateTitle,
  onUpdateUrl,
  onUpdateTags,
  onUpdateContent,
  onNotify,
}: ItemDetailPaneProps) {
  const titleInputId = useId();
  const urlInputId = useId();
  const tagInputId = useId();
  const dateInputId = useId();

  const expiry = getExpiryInfo(item.due_at, now);
  const isDone = item.status === 'done';
  const isPermanent = item.due_at === 0;

  const [titleDraft, setTitleDraft] = useState(item.title);
  const [urlDraft, setUrlDraft] = useState(item.url);
  const [tagInput, setTagInput] = useState('');
  const titleTimerRef = useRef<number | null>(null);
  const lastItemIdRef = useRef(item.id);
  const lastCommittedTitleRef = useRef(item.title);
  const lastCommittedUrlRef = useRef(item.url);

  useEffect(() => {
    if (lastItemIdRef.current !== item.id) {
      lastItemIdRef.current = item.id;
      lastCommittedTitleRef.current = item.title;
      lastCommittedUrlRef.current = item.url;
      setTitleDraft(item.title);
      setUrlDraft(item.url);
      setTagInput('');
      return;
    }
    if (item.title !== lastCommittedTitleRef.current) {
      lastCommittedTitleRef.current = item.title;
      setTitleDraft(item.title);
    }
    if (item.url !== lastCommittedUrlRef.current) {
      lastCommittedUrlRef.current = item.url;
      setUrlDraft(item.url);
    }
  }, [item.id, item.title, item.url]);

  useEffect(() => {
    return () => {
      if (titleTimerRef.current !== null) {
        window.clearTimeout(titleTimerRef.current);
      }
    };
  }, []);

  const handleTitleChange = (nextTitle: string) => {
    setTitleDraft(nextTitle);
    if (titleTimerRef.current !== null) {
      window.clearTimeout(titleTimerRef.current);
    }
    titleTimerRef.current = window.setTimeout(() => {
      lastCommittedTitleRef.current = nextTitle;
      onUpdateTitle(nextTitle.trim() || '未命名項目');
      titleTimerRef.current = null;
    }, 500);
  };

  const commitUrlChange = () => {
    const trimmed = urlDraft.trim();
    if (trimmed === lastCommittedUrlRef.current) return;
    lastCommittedUrlRef.current = trimmed;
    onUpdateUrl(trimmed);
  };

  const handleAddTag = (rawTag: string) => {
    const cleaned = rawTag.trim().replace(/^#/, '');
    if (!cleaned) return;
    if (item.tags.includes(cleaned)) {
      setTagInput('');
      return;
    }
    onUpdateTags([...item.tags, cleaned]);
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    onUpdateTags(item.tags.filter((t) => t !== tagToRemove));
  };

  const suggestedTags = allKnownTags
    .filter((t) => !item.tags.includes(t))
    .filter((t) => !tagInput.trim() || t.toLowerCase().includes(tagInput.trim().toLowerCase()))
    .slice(0, 6);

  return (
    <section
      aria-label="內容詳情與筆記"
      className="flex h-full flex-col bg-[var(--bg-surface)] text-[var(--text-primary)]"
    >
      {/* Top Action Toolbar (Omnivore Reader Header) */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleStatus}
            aria-pressed={isDone}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              isDone
                ? 'border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {isDone ? '已完成' : '標記完成'}
          </button>

          {!isDone && (
            <>
              {!isPermanent && (
                <button
                  type="button"
                  onClick={onExtend7Days}
                  className="tabular-nums inline-flex h-8 items-center rounded-lg border border-[var(--border-hairline)] px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  title="從現在起延長 7 天"
                >
                  +7d
                </button>
              )}
              <button
                type="button"
                onClick={onTogglePermanent}
                aria-pressed={isPermanent}
                aria-label={isPermanent ? '從珍藏移回全部列表' : '移至珍藏（常駐）'}
                title={isPermanent ? '從珍藏移回全部列表' : '移至珍藏（常駐）'}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  isPermanent
                    ? 'border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)]'
                    : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isPermanent ? 'fill-current' : ''}`} aria-hidden="true" />
                <span>{isPermanent ? '移回列表' : '珍藏'}</span>
              </button>
            </>
          )}

          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              原網址
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onDelete}
            aria-label="刪除項目"
            title="刪除項目"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleExpandFull}
            aria-label={isExpandedFull ? '還原分割視圖' : '展開全寬檢視'}
            title={isExpandedFull ? '還原分割視圖' : '展開全寬檢視'}
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] xl:inline-flex"
          >
            {isExpandedFull ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="關閉詳情面板"
            title="關閉"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="overscroll-contain flex-1 overflow-y-auto p-5 sm:p-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {/* Headline + Meta */}
          <div className="space-y-3">
            <div>
              <label htmlFor={titleInputId} className="sr-only">
                標題
              </label>
              <input
                id={titleInputId}
                type="text"
                value={titleDraft}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="輸入標題…"
                className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 -mx-2 text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)] transition-colors hover:border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]/40 focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)] sm:text-xl"
              />
            </div>

            {/* Metadata Strip: Domain, Created Date, Expiry Status & Date Picker */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text-secondary)]">
                {item.domain || '純筆記'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                加入於 {new Date(item.created_at).toLocaleDateString('zh-TW')}
              </span>
              {!isDone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`tabular-nums inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] ${expiry.badgeClass}`}
                  >
                    {expiry.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetCustomDueAt(Date.now() + 14 * DAY_MS)}
                    className="tabular-nums rounded-md border border-[var(--border-hairline)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    +14d
                  </button>
                  <label htmlFor={dateInputId} className="relative inline-flex items-center">
                    <span className="sr-only">自訂提醒期限</span>
                    <Calendar
                      className="pointer-events-none absolute left-2 h-3 w-3 text-[var(--text-faint)]"
                      aria-hidden="true"
                    />
                    <input
                      id={dateInputId}
                      type="date"
                      value={formatDateInputValue(item.due_at)}
                      onChange={(e) => {
                        if (!e.target.value) return;
                        const picked = new Date(`${e.target.value}T23:59:59`).getTime();
                        if (Number.isFinite(picked)) {
                          onSetCustomDueAt(picked);
                        }
                      }}
                      className="tabular-nums h-6 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-6 pr-1.5 text-[11px] text-[var(--text-secondary)]"
                    />
                  </label>
                </>
              )}
            </div>

            {/* Editable URL Bar */}
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" aria-hidden="true" />
              <label htmlFor={urlInputId} className="sr-only">
                連結網址
              </label>
              <input
                id={urlInputId}
                type="text"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                onBlur={commitUrlChange}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitUrlChange();
                  }
                }}
                placeholder="輸入或修改網址（留空會轉為純筆記）…"
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none"
              />
              {urlDraft.trim() !== item.url && (
                <button
                  type="button"
                  onClick={commitUrlChange}
                  className="shrink-0 rounded-md bg-[var(--cta-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--cta-text)] hover:bg-[var(--cta-bg-hover)]"
                >
                  更新網址
                </button>
              )}
            </div>

            {/* Inline Tag Editor */}
            <div className="flex flex-wrap items-center gap-1.5 border-y border-[var(--border-hairline)] py-2.5">
              <Tag className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" aria-hidden="true" />
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`移除標籤 ${tag}`}
                    className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}

              <div className="inline-flex items-center gap-1">
                <label htmlFor={tagInputId} className="sr-only">
                  新增標籤
                </label>
                <input
                  id={tagInputId}
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag(tagInput);
                    }
                  }}
                  placeholder="新增標籤…"
                  className="h-6 w-24 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
                />
                <button
                  type="button"
                  onClick={() => handleAddTag(tagInput)}
                  aria-label="加入標籤"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              {suggestedTags.length > 0 && (
                <div className="flex w-full flex-wrap items-center gap-1 pt-1">
                  <span className="text-[11px] text-[var(--text-faint)]">常用：</span>
                  {suggestedTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleAddTag(tag)}
                      className="rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      +{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Media Preview (hidden automatically for note) */}
          {item.type !== 'note' && (
            <MediaPreview
              item={item}
              onRefreshTitle={(newTitle) => {
                lastCommittedTitleRef.current = newTitle;
                setTitleDraft(newTitle);
                onUpdateTitle(newTitle);
              }}
              onNotify={onNotify}
            />
          )}

          {/* Markdown Notes + Zero-Key AI / NotebookLM Shortcuts */}
          <MarkdownEditor
            item={item}
            notebookLmUrl={notebookLmUrl}
            onSaveContent={onUpdateContent}
            onNotify={onNotify}
          />
        </div>
      </div>
    </section>
  );
}
