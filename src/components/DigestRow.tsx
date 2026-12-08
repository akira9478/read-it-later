import { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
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

function TypeIcon({ type }: { type: DigestItem['type'] }) {
  switch (type) {
    case 'youtube':
      return (
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600"
          title="YouTube 影片"
        >
          <Youtube className="h-4 w-4" />
        </span>
      );
    case 'instagram':
      return (
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-pink-50 text-pink-600"
          title="Instagram 貼文 / Reels"
        >
          <Instagram className="h-4 w-4" />
        </span>
      );
    case 'article':
      return (
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"
          title="網頁文章"
        >
          <Globe className="h-4 w-4" />
        </span>
      );
    case 'note':
      return (
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600"
          title="純筆記"
        >
          <StickyNote className="h-4 w-4" />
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
    .slice(0, 6);

  return (
    <div
      id={`digest-item-${item.id}`}
      className={`group rounded-xl border bg-white transition-all duration-200 ${
        isHighlighted
          ? 'animate-duplicate-highlight border-indigo-400 ring-2 ring-indigo-200'
          : isExpanded
            ? 'border-indigo-300 shadow-md shadow-slate-200/60'
            : 'border-slate-200/90 hover:border-slate-300 hover:shadow-xs'
      } ${shouldDim ? 'opacity-65 hover:opacity-100' : 'opacity-100'}`}
    >
      {/* Compact Row */}
      <div
        role="button"
        tabIndex={0}
        onClick={onToggleExpand}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand();
          }
        }}
        className="flex cursor-pointer flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-3"
      >
        {/* Left group: Checkbox + Expand chevron + Type icon + Title + Tags */}
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleStatus();
            }}
            title={isDone ? '移回待看清單' : '標記為已消化'}
            aria-label={isDone ? '移回待看清單' : '標記為已消化'}
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition sm:mt-0 ${
              isDone
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 bg-white text-transparent hover:border-emerald-500 hover:text-emerald-500'
            }`}
          >
            <Check className="h-3.5 w-3.5 stroke-[3]" />
          </button>

          <TypeIcon type={item.type} />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3
                className={`truncate text-sm font-medium sm:text-[15px] ${
                  isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                }`}
                title={item.title}
              >
                {item.title || '未命名項目'}
              </h3>

              {item.content_md.trim() && (
                <span
                  className="inline-flex items-center text-slate-400"
                  title="已有 Markdown 筆記"
                >
                  <FileText className="h-3.5 w-3.5" />
                </span>
              )}

              {item.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTagClick(tag);
                  }}
                  className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700"
                >
                  #{tag}
                </button>
              ))}
            </div>

            {/* Mobile meta line */}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 sm:hidden">
              <span>{item.domain || '純筆記'}</span>
              <span>·</span>
              {!isDone ? (
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] ${expiry.badgeClass}`}
                >
                  {expiry.label}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">
                  ✓ 已消化
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right group: Domain · Expiry + Quick Actions */}
        <div className="flex items-center justify-between gap-2 pl-7 sm:justify-end sm:pl-0">
          <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
            <span className="max-w-[140px] truncate text-slate-400">
              {item.domain || '純筆記'}
            </span>
            <span className="text-slate-300">·</span>
            {!isDone ? (
              <span
                className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] ${expiry.badgeClass}`}
              >
                {expiry.label}
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">
                ✓ 已消化
              </span>
            )}
          </div>

          <div
            className="flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {!isDone && (
              <>
                <button
                  type="button"
                  onClick={onExtend7Days}
                  title="從現在起延長 7 天保鮮期"
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  +7d
                </button>
                <button
                  type="button"
                  onClick={onTogglePermanent}
                  title={isPermanent ? '取消常駐（改為 7 天保鮮期）' : '設為常駐（永不逾期）'}
                  className={`inline-flex items-center justify-center rounded-md border px-2 py-1 text-xs font-semibold transition ${
                    isPermanent
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700'
                  }`}
                >
                  <InfinityIcon className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onDelete}
              title="刪除項目"
              className="inline-flex items-center justify-center rounded-md border border-transparent p-1.5 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleExpand}
              title={isExpanded ? '收合面板' : '展開消化區'}
              className="inline-flex items-center justify-center rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Accordion Drawer */}
      {isExpanded && (
        <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-4 sm:px-5 sm:py-5">
          <div
            className={
              item.type === 'note'
                ? 'grid grid-cols-1 gap-4'
                : 'grid grid-cols-1 gap-5 lg:grid-cols-12'
            }
          >
            {/* Left Column: Media Preview (hidden for note) */}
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

            {/* Right Column: In-place Editing & Markdown Notes */}
            <div className={item.type === 'note' ? 'space-y-4' : 'space-y-4 lg:col-span-7'}>
              {/* Editable Title */}
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  標題（點擊直接修改）
                </label>
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base font-semibold text-slate-900 shadow-2xs transition focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  placeholder="輸入標題…"
                />
              </div>

              {/* Tags + Expiry Controls */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Tag Editor */}
                <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Tag className="h-3.5 w-3.5" />
                    標籤
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700"
                      >
                        #{tag}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          className="rounded-full p-0.5 hover:bg-indigo-200/70"
                          aria-label={`移除標籤 ${tag}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <div className="inline-flex items-center gap-1">
                      <input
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
                        className="w-24 rounded-md border border-slate-200 px-2 py-0.5 text-xs text-slate-700 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddTag(tagInput)}
                        className="rounded-md bg-slate-100 p-1 text-slate-600 hover:bg-indigo-100 hover:text-indigo-700"
                        title="加入標籤"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {suggestedTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">
                      <span className="text-[11px] text-slate-400">常用：</span>
                      {suggestedTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleAddTag(tag)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          +{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Expiry Controller */}
                <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock className="h-3.5 w-3.5" />
                      保鮮期限
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] ${expiry.badgeClass}`}
                    >
                      {expiry.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onExtend7Days}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      +7 天
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetCustomDueAt(Date.now() + 14 * DAY_MS)}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      +14 天
                    </button>
                    <button
                      type="button"
                      onClick={onTogglePermanent}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                        isPermanent
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700'
                      }`}
                    >
                      {isPermanent ? '取消常駐' : '設為常駐'}
                    </button>
                    <input
                      type="date"
                      value={formatDateInputValue(item.due_at)}
                      onChange={(e) => {
                        if (!e.target.value) return;
                        const picked = new Date(`${e.target.value}T23:59:59`).getTime();
                        if (Number.isFinite(picked)) {
                          onSetCustomDueAt(picked);
                        }
                      }}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 focus:border-indigo-400 focus:outline-none"
                      aria-label="自訂到期日"
                    />
                  </div>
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
    </div>
  );
}
