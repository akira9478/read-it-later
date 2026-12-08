import {
  Check,
  FileText,
  Film,
  Globe,
  Instagram,
  Pin,
  RotateCcw,
  Star,
  StickyNote,
  Trash2,
  Youtube,
} from 'lucide-react';
import type { DigestItem } from '../types';
import { getExpiryInfo } from '../utils/expiry';

interface ItemRowProps {
  item: DigestItem;
  isSelected: boolean;
  isHighlighted: boolean;
  isCompactLayout: boolean;
  now: number;
  onSelect: () => void;
  onToggleStatus: () => void;
  onExtend7Days: () => void;
  onTogglePermanent: () => void;
  onDelete: () => void;
  onTagClick: (tag: string) => void;
}

function TypeIcon({ type }: { type: DigestItem['type'] }) {
  switch (type) {
    case 'youtube':
      return <Youtube className="h-4 w-4 shrink-0 text-[#dc2626]" aria-hidden="true" />;
    case 'instagram':
      return <Instagram className="h-4 w-4 shrink-0 text-[#db2777]" aria-hidden="true" />;
    case 'facebook':
      return <Film className="h-4 w-4 shrink-0 text-[#1877f2]" aria-hidden="true" />;
    case 'article':
      return <Globe className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />;
    case 'note':
      return <StickyNote className="h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />;
  }
}

export function ItemRow({
  item,
  isSelected,
  isHighlighted,
  isCompactLayout,
  now,
  onSelect,
  onToggleStatus,
  onExtend7Days,
  onTogglePermanent,
  onDelete,
  onTagClick,
}: ItemRowProps) {
  const expiry = getExpiryInfo(item.due_at, now);
  const isDone = item.status === 'done';
  const isPermanent = item.due_at === 0;
  const shouldDim = !isSelected && !isDone && expiry.isOverdue;

  const expiryAccentClass = isDone
    ? 'border-l-[3px] border-l-transparent'
    : expiry.state === 'overdue'
      ? 'border-l-[3px] border-l-[var(--danger)] bg-[var(--danger-bg)]/45'
      : expiry.state === 'today'
        ? 'border-l-[3px] border-l-[var(--danger)] bg-[var(--danger-bg)]/25'
        : expiry.state === 'warning'
          ? 'border-l-[3px] border-l-[var(--warning)]'
          : 'border-l-[3px] border-l-transparent';

  return (
    <div
      id={`digest-item-${item.id}`}
      className={`group flex flex-col gap-2 px-3.5 py-3 transition-[background-color,opacity] duration-150 sm:flex-row sm:items-center sm:gap-3 sm:px-4 ${expiryAccentClass} ${
        isHighlighted ? 'animate-duplicate-highlight' : ''
      } ${
        isSelected ? 'bg-[var(--bg-selected)]' : 'hover:bg-[var(--bg-hover)]'
      } ${shouldDim ? 'opacity-65 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'}`}
    >
      {/* Left: Clickable Main Content */}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <button
          type="button"
          onClick={onSelect}
          aria-current={isSelected ? 'true' : undefined}
          className="flex min-w-0 items-center gap-2 rounded text-left"
        >
          <TypeIcon type={item.type} />
          <span
            className={`truncate text-[14px] font-medium ${
              isDone
                ? 'text-[var(--text-muted)] line-through'
                : expiry.isUrgent
                  ? 'text-[var(--danger)]'
                  : 'text-[var(--text-primary)]'
            }`}
            title={item.title}
          >
            {item.title || '未命名項目'}
          </span>
          {item.content_md.trim() && (
            <FileText
              className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]"
              aria-label="包含筆記"
            />
          )}
        </button>

        {/* Meta line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-[11.5px] text-[var(--text-muted)]">
          <span className="truncate max-w-[160px]">{item.domain || '純筆記'}</span>

          {!isDone && (
            <>
              <span aria-hidden="true" className="text-[var(--text-faint)] sm:hidden">
                ·
              </span>
              <span
                className={`tabular-nums inline-flex items-center gap-1 sm:hidden ${
                  expiry.isUrgent
                    ? 'font-semibold text-[var(--danger)]'
                    : expiry.state === 'warning'
                      ? 'font-medium text-[var(--warning)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {expiry.state === 'permanent' && <Pin className="h-3 w-3" aria-hidden="true" />}
                {expiry.label}
              </span>
            </>
          )}

          {item.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {item.tags.slice(0, isCompactLayout ? 2 : 4).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onTagClick(tag)}
                  className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                >
                  #{tag}
                </button>
              ))}
              {item.tags.length > (isCompactLayout ? 2 : 4) && (
                <span className="tabular-nums text-[11px] text-[var(--text-faint)]">
                  +{item.tags.length - (isCompactLayout ? 2 : 4)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Expiry Status Pill + Explicit Action Buttons */}
      <div className="flex shrink-0 items-center justify-between gap-2 pl-6 sm:justify-end sm:pl-0">
        <div className="hidden sm:block">
          {!isDone ? (
            <span
              className={`tabular-nums inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] ${expiry.badgeClass}`}
            >
              {expiry.label}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-md border border-[var(--success-border)] bg-[var(--success-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--success)]">
              已完成
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!isDone && (
            <>
              {!isPermanent && (
                <button
                  type="button"
                  onClick={onExtend7Days}
                  title="從現在起延長 7 天"
                  aria-label={`延長「${item.title}」7 天`}
                  className="tabular-nums inline-flex h-7 min-w-[32px] items-center justify-center rounded-md px-1.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                >
                  +7d
                </button>
              )}
              <button
                type="button"
                onClick={onTogglePermanent}
                title={isPermanent ? '從珍藏拿回全部列表' : '移至珍藏（常駐保存）'}
                aria-label={isPermanent ? `將「${item.title}」從珍藏移回全部列表` : `將「${item.title}」移至珍藏`}
                aria-pressed={isPermanent}
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                  isPermanent
                    ? 'border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)] hover:opacity-90'
                    : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isPermanent ? 'fill-current' : ''}`} aria-hidden="true" />
                {isPermanent && <span>移回列表</span>}
              </button>
            </>
          )}

          {/* Explicit Complete / Restore Button instead of Checkbox */}
          <button
            type="button"
            onClick={onToggleStatus}
            aria-label={isDone ? `將「${item.title}」移回全部列表` : `將「${item.title}」標記完成`}
            className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
              isDone
                ? 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--success-border)] hover:bg-[var(--success-bg)] hover:text-[var(--success)]'
            }`}
          >
            {isDone ? (
              <>
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                移回列表
              </>
            ) : (
              <>
                <Check className="h-3 w-3" aria-hidden="true" />
                完成
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onDelete}
            title="刪除"
            aria-label={`刪除「${item.title}」`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-faint)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
