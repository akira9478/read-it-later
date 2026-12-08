import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  FileUp,
  Film,
  Globe,
  Instagram,
  ListPlus,
  StickyNote,
  Tag,
  Upload,
  X,
  Youtube,
} from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { ItemType } from '../types';
import {
  parseBookmarkHtml,
  parseMultilineUrls,
  type ImportCandidate,
} from '../utils/batchImport';
import { DAY_MS } from '../utils/expiry';

interface BatchImportModalProps {
  open: boolean;
  existingUrls: Set<string>;
  defaultExpiryDays: number;
  onClose: () => void;
  onConfirmImport: (
    candidates: ImportCandidate[],
    options: { extraTags: string[]; dueAt: number }
  ) => Promise<void>;
}

type ImportTab = 'multiline' | 'file';
type ExpiryChoice = 'default' | '14d' | 'permanent';

function SmallTypeIcon({ type }: { type: ItemType }) {
  switch (type) {
    case 'youtube':
      return <Youtube className="h-3.5 w-3.5 shrink-0 text-[#dc2626]" aria-hidden="true" />;
    case 'instagram':
      return <Instagram className="h-3.5 w-3.5 shrink-0 text-[#db2777]" aria-hidden="true" />;
    case 'facebook':
      return <Film className="h-3.5 w-3.5 shrink-0 text-[#1877f2]" aria-hidden="true" />;
    case 'article':
      return <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />;
    case 'note':
      return <StickyNote className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" aria-hidden="true" />;
  }
}

export function BatchImportModal({
  open,
  existingUrls,
  defaultExpiryDays,
  onClose,
  onConfirmImport,
}: BatchImportModalProps) {
  const [tab, setTab] = useState<ImportTab>('multiline');
  const [multilineText, setMultilineText] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileCandidates, setFileCandidates] = useState<ImportCandidate[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [extraTagInput, setExtraTagInput] = useState('');
  const [expiryChoice, setExpiryChoice] = useState<ExpiryChoice>('default');
  const [importing, setImporting] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const headingId = useId();
  const textareaId = useId();
  const extraTagId = useId();

  useDialogA11y(open, dialogRef, onClose, textareaRef);

  useEffect(() => {
    if (open) {
      setTab('multiline');
      setMultilineText('');
      setFileName('');
      setFileCandidates([]);
      setFileError(null);
      setExtraTagInput('');
      setExpiryChoice('default');
      setImporting(false);
    }
  }, [open]);

  const rawCandidates = useMemo(() => {
    if (tab === 'file') return fileCandidates;
    if (!multilineText.trim()) return [];
    return parseMultilineUrls(multilineText);
  }, [tab, fileCandidates, multilineText]);

  const { freshCandidates, duplicateCount } = useMemo(() => {
    const fresh: ImportCandidate[] = [];
    let dupes = 0;
    for (const item of rawCandidates) {
      if (existingUrls.has(item.url)) {
        dupes++;
      } else {
        fresh.push(item);
      }
    }
    return { freshCandidates: fresh, duplicateCount: dupes };
  }, [rawCandidates, existingUrls]);

  if (!open) return null;

  const handleFileSelected = async (file: File) => {
    setFileError(null);
    setFileName(file.name);
    try {
      const content = await file.text();
      const lowerName = file.name.toLowerCase();

      const parsed =
        lowerName.endsWith('.html') || lowerName.endsWith('.htm')
          ? parseBookmarkHtml(content)
          : parseMultilineUrls(content);

      if (parsed.length === 0) {
        setFileCandidates([]);
        setFileError('此檔案中未偵測到有效網址，請確認格式為瀏覽器書籤 HTML 或純文字網址清單。');
        return;
      }

      setFileCandidates(parsed);
    } catch {
      setFileCandidates([]);
      setFileError('檔案讀取失敗，請確認格式為書籤 HTML 或純文字檔。');
    }
  };

  const handleImport = async () => {
    if (freshCandidates.length === 0) return;
    setImporting(true);
    const now = Date.now();
    const dueAt =
      expiryChoice === 'permanent'
        ? 0
        : expiryChoice === '14d'
          ? now + 14 * DAY_MS
          : defaultExpiryDays > 0
            ? now + defaultExpiryDays * DAY_MS
            : 0;

    const extraTags = extraTagInput
      .split(/[,，\s]+/)
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    await onConfirmImport(freshCandidates, { extraTags, dueAt });
    setImporting(false);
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
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)]"
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div className="flex items-center gap-2">
            <FileUp className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <h2 id={headingId} className="text-balance text-sm font-semibold">
              批次匯入
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉批次匯入"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="overscroll-contain flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {/* Tab Switcher */}
          <div
            className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
            role="tablist"
            aria-label="選擇匯入方式"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'multiline'}
              onClick={() => setTab('multiline')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === 'multiline'
                  ? 'bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
              貼上多筆網址（一行一筆）
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'file'}
              onClick={() => setTab('file')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === 'file'
                  ? 'bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              匯入書籤 HTML / 文字檔
            </button>
          </div>

          {/* Tab 1: Multiline URL Paste */}
          {tab === 'multiline' && (
            <div className="space-y-1.5">
              <label htmlFor={textareaId} className="block text-xs font-medium text-[var(--text-primary)]">
                貼上多行網址（支援每行附帶標題或分享文案，自動去重與清洗追蹤參數）
              </label>
              <textarea
                id={textareaId}
                ref={textareaRef}
                rows={7}
                value={multilineText}
                onChange={(e) => setMultilineText(e.target.value)}
                placeholder={'https://youtu.be/dQw4w9WgXcQ\nhttps://www.instagram.com/reel/...\n前端好文 https://web.dev/articles/indexeddb'}
                className="w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-strong)]"
              />
            </div>
          )}

          {/* Tab 2: Bookmarks HTML / Text File */}
          {tab === 'file' && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--text-muted)]">
                支援 Chrome / Edge / Firefox / Safari 匯出的書籤 <code className="rounded bg-[var(--bg-subtle)] px-1">.html</code>（資料夾會自動轉為標籤）或每行一個網址的 <code className="rounded bg-[var(--bg-subtle)] px-1">.txt</code> 檔。
              </p>

              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-sidebar)]/60 px-6 py-8 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]">
                <Upload className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    {fileName ? `已選擇：${fileName}` : '點擊選擇檔案（.html / .txt）'}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    完全於瀏覽器本機解析，不會上傳至任何伺服器
                  </p>
                </div>
                <input
                  type="file"
                  accept=".html,.htm,.txt,text/html,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void handleFileSelected(f);
                      e.target.value = '';
                    }
                  }}
                />
              </label>

              {fileError && (
                <p className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
                  {fileError}
                </p>
              )}
            </div>
          )}

          {/* Shared Batch Options */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)]/50 p-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor={extraTagId} className="flex items-center gap-1 text-xs font-medium text-[var(--text-primary)]">
                <Tag className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                附加共同標籤（選填，逗號分隔）
              </label>
              <input
                id={extraTagId}
                type="text"
                value={extraTagInput}
                onChange={(e) => setExtraTagInput(e.target.value)}
                placeholder="例如：待整理, 參考資料"
                className="h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                匯入位置與期限
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  {
                    id: 'default' as ExpiryChoice,
                    label: defaultExpiryDays > 0 ? `列表（${defaultExpiryDays} 天）` : '列表',
                  },
                  { id: '14d' as ExpiryChoice, label: '列表（14 天）' },
                  { id: 'permanent' as ExpiryChoice, label: '放入珍藏（常駐）' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={expiryChoice === opt.id}
                    onClick={() => setExpiryChoice(opt.id)}
                    className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      expiryChoice === opt.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Preview */}
          {rawCandidates.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                  可匯入 {freshCandidates.length} 筆新項目
                </span>
                {duplicateCount > 0 && (
                  <span className="tabular-nums text-[var(--warning)]">
                    已自動略過 {duplicateCount} 筆列表中重複的網址
                  </span>
                )}
              </div>

              {freshCandidates.length > 0 && (
                <ul className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)]">
                  {freshCandidates.slice(0, 5).map((item) => (
                    <li key={item.url} className="flex items-center gap-2 px-3 py-2 text-xs">
                      <SmallTypeIcon type={item.type} />
                      <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                        {item.domain}
                      </span>
                    </li>
                  ))}
                  {freshCandidates.length > 5 && (
                    <li className="tabular-nums bg-[var(--bg-sidebar)] px-3 py-1.5 text-center text-[11px] text-[var(--text-muted)]">
                      …還有 {freshCandidates.length - 5} 筆項目
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}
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
            disabled={importing || freshCandidates.length === 0}
            onClick={() => void handleImport()}
            className="tabular-nums h-9 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {importing ? '匯入中…' : `確認匯入 ${freshCandidates.length} 筆`}
          </button>
        </div>
      </div>
    </div>
  );
}
