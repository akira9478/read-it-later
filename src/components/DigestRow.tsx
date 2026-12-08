import { useEffect, useId, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  FileText,
  Globe,
  Infinity as InfinityIcon,
  Instagram,
  Plus,
  StickyNote,
  Tag,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import type { DigestItem } from '../types';
import { DAY_MS, getExpiryInfo } from '../utils/expiry';
import { MarkdownEditor } from './MarkdownEditor';
import { MediaPreview } from './MediaPreview';

interface DigestRowProps {
  item: DigestItem;
  isExpanded: boolean;
  isHighlighted: boolean;
  allKnownTags: string[];
  notebookLmUrl: string;
  now: number;
  onToggleExpand: () => void;
  onToggleStatus: () => void;
  onExtend7Days: () => void;
  onTogglePermanent: () => void;
  onSetCustomDueAt: (dueAt: number) => void;
  onDelete: () => void;
  onUpdateTitle: (title: string) => void;
  onUpdateTags: (tags: string[]) => void;
  onUpdateContent: (contentMd: string) => void;
  onTagClick: (tag: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

function TypeBadge({ type }: { type: DigestItem['type'] }) {
  switch (type) {
    case 'youtube':
      return (
        <span
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[#e5484d]"
          aria-hidden="true"
          title="YouTube 影片"
        >
          <Youtube className="h-3.5 w-3.5" />
        </span>
      );
    case 'instagram':
      return (
        <span
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[#e1306c]"
          aria-hidden="true"
          title="Instagram"
        >
          <Instagram className="h-3.5 w-3.5" />
        </span>
      );
    case 'article':
      return (
        <span
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
          aria-hidden="true"
          title="網頁文章"
        >
          <Globe className="h-3.5 w-3.5" />
        </span>
      );
    case 'note':
      return (
        <span
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[var(--warning)]"
          aria-hidden="true"
          title="純筆記"
        >
          <StickyNote className="h-3.5 w-3.5" />
        </span>
      );
  }
}

function formatDateInputValue(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function DigestRow({
  item,
  isExpanded,
  isHighlighted,
  allKnownTags,
  notebookLmUrl,
  now,
  onToggleExpand,
  onToggleStatus,
  onExtend7Days,
  onTogglePermanent,
  onSetCustomDueAt,
  onDelete,
  onUpdateTitle,
  onUpdateTags,
  onUpdateContent,
  onTagClick,
  onNotify,
}: DigestRowProps) {
  const drawerId = useId();
  const titleInputId = useId();
  const tagInputId = useId();
  const dateInputId = useId();

  const expiry = getExpiryInfo(item.due_at, now);
  const isDone = item.status === 'done';
  const isPermanent = item.due_at === 0;
  const shouldDim = !isExpanded && !isDone && expiry.isOverdue;

  const [titleDraft, setTitleDraft] = useState(item.title);
  const [tagInput, setTagInput] = useState('');
  const titleTimerRef = useRef<number | null>(null);
  const lastCommittedTitleRef = useRef(item.title);

  useEffect(() => {
    if (item.title !== lastCommittedTitleRef.current) {
      lastCommittedTitleRef.current = item.title;
      setTitleDraft(item.title);
    }
  }, [item.title]);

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
    .slice(0, 5);

  return (
    <article
      id={`digest-item-${item.id}`}
      className={`group relative transition-[opacity,background-color] duration-150 ${
        isHighlighted ? 'animate-duplicate-highlight' : ''
      } ${
        isExpanded
          ? 'bg-[var(--bg-surface)]'
          : 'bg-transparent hover:bg-[var(--bg-hover)]'
      } ${shouldDim ? 'opacity-65 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'}`}
    >
      {/* Compact Row — semantic sibling controls (zero nested interactive elements) */}
      <div className="flex items-start gap-2 px-3 py-2.5 sm:items-center sm:gap-2.5 sm:px-4 sm:py-3">
        {/* 1. Completion Checkbox */}
        <button
          type="button"
          onClick={onToggleStatus}
          aria-pressed={isDone}
          aria-label={isDone ? `將「${item.title}」移回待看清單` : `將「${item.title}」標記為已消化`}
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-[background-color,color] hover:bg-[var(--bg-active)] sm:mt-0"
        >
          <span
            className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border transition-[background-color,border-color,color,transform] duration-150 ${
              isDone
                ? 'border-[var(--success)] bg-[var(--success)] text-white'
                : 'border-[var(--border-strong)] bg-transparent text-transparent group-hover:border-[var(--text-secondary)]'
            }`}
          >
            <Check className="h-3 w-3 stroke-[3]" />
          </span>
        </button>

        {/* 2. Primary Expand Trigger (Type + Title + Mobile Meta) */}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              aria-controls={drawerId}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-0.5 text-left transition-colors"
            >
              <TypeBadge type={item.type} />
              <span
                className={`truncate text-[14px] font-medium tracking-[-0.01em] ${
                  isDone
                    ? 'text-[var(--text-muted)] line-through'
                    : 'text-[var(--text-primary)]'
                }`}
                title={item.title}
              >
                {item.title || '未命名項目'}
              </span>
              {item.content_md.trim() && (
                <span
                  className="inline-flex shrink-0 items-center text-[var(--text-faint)]"
                  title="已有 Markdown 筆記"
                  aria-label="已有筆記"
                >
                  <FileText className="h-3.5 w-3.5" />
                </span>
              )}
            </button>

            {/* Inline Tags (desktop) */}
            {item.tags.length > 0 && (
              <div className="hidden shrink-0 items-center gap-1 md:flex">
                {item.tags.slice(0, 3).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTagClick(tag)}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    #{tag}
                  </button>
                ))}
                {item.tags.length > 3 && (
                  <span className="tabular-nums text-[11px] text-[var(--text-faint)]">
                    +{item.tags.length - 3}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Mobile secondary metadata line */}
          <div className="flex flex-wrap items-center gap-1.5 pl-8 text-[11px] text-[var(--text-muted)] sm:hidden">
            <span className="truncate max-w-[140px]">{item.domain || '純筆記'}</span>
            <span aria-hidden="true">·</span>
            {!isDone ? (
              <span
                className={`tabular-nums inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] ${expiry.badgeClass}`}
              >
                {expiry.label}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-md border border-[var(--success-border)] bg-[var(--success-bg)] px-1.5 py-0.5 text-[11px] text-[var(--success)]">
                ✓ 已消化
              </span>
            )}
            {item.tags.slice(0, 2).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]"
              >
                #{tag}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Right Column: Domain · Expiry + Quiet Row Actions */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-2 text-xs text-[var(--text-muted)] sm:flex">
            <span className="max-w-[120px] truncate text-[12px] text-[var(--text-muted)]">
              {item.domain || '純筆記'}
            </span>
            <span className="text-[var(--text-faint)]" aria-hidden="true">
              ·
            </span>
            {!isDone ? (
              <span
                className={`tabular-nums inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] leading-tight ${expiry.badgeClass}`}
              >
                {expiry.label}
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center rounded-md border border-[var(--success-border)] bg-[var(--success-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--success)]">
                ✓ 已消化
              </span>
            )}
          </div>

          {/* Row Quick Actions */}
          <div className="flex items-center gap-0.5">
            {!isDone && (
              <>
                <button
                  type="button"
                  onClick={onExtend7Days}
                  title="從現在起延長 7 天保鮮期"
                  aria-label={`延長「${item.title}」7 天保鮮期`}
                  className="tabular-nums inline-flex h-8 min-w-[34px] items-center justify-center rounded-md px-1.5 text-[11px] font-medium text-[var(--text-muted)] transition-[background-color,color] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                >
                  +7d
                </button>
                <button
                  type="button"
                  onClick={onTogglePermanent}
                  title={isPermanent ? '取消常駐（恢復 7 天）' : '設為常駐（永不逾期）'}
                  aria-label={isPermanent ? `取消「${item.title}」常駐` : `將「${item.title}」設為常駐`}
                  aria-pressed={isPermanent}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-[background-color,color] ${
                    isPermanent
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <InfinityIcon className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            {/* Subtle divider separating destructive action */}
            <span
              className="mx-0.5 hidden h-3.5 w-px bg-[var(--border-hairline)] sm:inline-block"
              aria-hidden="true"
            />

            <button
              type="button"
              onClick={onDelete}
              title="刪除項目"
              aria-label={`刪除「${item.title}」`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-faint)] transition-[background-color,color] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              aria-controls={drawerId}
              aria-label={isExpanded ? '收合消化面板' : '展開消化面板'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-[background-color,color,transform] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-150 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Expanded Accordion Drawer */}
      {isExpanded && (
        <div
          id={drawerId}
          className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/45 px-4 py-5 sm:px-6 sm:py-6"
        >
          <div
            className={
              item.type === 'note'
                ? 'grid grid-cols-1 gap-5'
                : 'grid grid-cols-1 gap-6 lg:grid-cols-12'
            }
          >
            {/* Left Column: Media Preview (hidden automatically for note) */}
            {item.type !== 'note' && (
              <div className="lg:col-span-5">
                <MediaPreview
                  item={item}
                  onRefreshTitle={(newTitle) => {
                    lastCommittedTitleRef.current = newTitle;
                    setTitleDraft(newTitle);
                    onUpdateTitle(newTitle);
                  }}
                  onNotify={onNotify}
                />
              </div>
            )}

            {/* Right Column: Editorial Inline Title + Metadata Strip + Markdown Editor */}
            <div className={item.type === 'note' ? 'space-y-4' : 'space-y-4 lg:col-span-7'}>
              {/* Seamless Editorial Headline Input */}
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
                  className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 -mx-2 text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)] transition-[background-color,border-color] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-surface)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                />
              </div>

              {/* Clean Whitespace-Grouped Metadata Bar (Tags + Expiry) */}
              <div className="flex flex-col gap-3 border-y border-[var(--border-hairline)] py-3 sm:flex-row sm:items-start sm:justify-between">
                {/* Tags */}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <Tag
                    className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]"
                    aria-hidden="true"
                  />
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)]"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        aria-label={`移除標籤 ${tag}`}
                        className="rounded p-0.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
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
                      className="h-7 w-24 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddTag(tagInput)}
                      aria-label="加入標籤"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {suggestedTags.length > 0 && (
                    <div className="flex w-full flex-wrap items-center gap-1 pt-1">
                      <span className="text-[11px] text-[var(--text-faint)]">建議：</span>
                      {suggestedTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleAddTag(tag)}
                          className="rounded-md px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                        >
                          +{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Expiry Controls */}
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <span
                    className={`tabular-nums inline-flex items-center rounded-md border px-2 py-1 text-[11px] ${expiry.badgeClass}`}
                  >
                    {expiry.label}
                  </span>
                  <button
                    type="button"
                    onClick={onExtend7Days}
                    className="tabular-nums h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    +7 天
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetCustomDueAt(Date.now() + 14 * DAY_MS)}
                    className="tabular-nums h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    +14 天
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePermanent}
                    aria-pressed={isPermanent}
                    className={`h-7 rounded-md border px-2 text-xs font-medium transition-colors ${
                      isPermanent
                        ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {isPermanent ? '取消常駐' : '常駐'}
                  </button>
                  <label htmlFor={dateInputId} className="relative inline-flex items-center">
                    <span className="sr-only">自訂到期日</span>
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
                      className="tabular-nums h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-6 pr-2 text-xs text-[var(--text-secondary)]"
                    />
                  </label>
                </div>
              </div>

              {/* Markdown Editor + AI Shortcuts */}
              <MarkdownEditor
                item={item}
                notebookLmUrl={notebookLmUrl}
                onSaveContent={onUpdateContent}
                onNotify={onNotify}
              />
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
