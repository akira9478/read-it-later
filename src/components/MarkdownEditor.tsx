import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  BookOpen,
  CheckSquare,
  Columns2,
  Edit3,
  Eye,
  Heading2,
  List,
  Quote,
  Sparkles,
} from 'lucide-react';
import type { DigestItem } from '../types';
import {
  copyPromptAndOpenGemini,
  copyUrlAndOpenNotebookLM,
  openWithChatGPT,
} from '../utils/aiShortcuts';
import { renderSafeMarkdown } from '../utils/markdown';

type EditorMode = 'edit' | 'preview' | 'split';

interface MarkdownEditorProps {
  item: DigestItem;
  notebookLmUrl: string;
  onSaveContent: (contentMd: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function MarkdownEditor({
  item,
  notebookLmUrl,
  onSaveContent,
  onNotify,
}: MarkdownEditorProps) {
  const [value, setValue] = useState(item.content_md);
  const [mode, setMode] = useState<EditorMode>('edit');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const timerRef = useRef<number | null>(null);
  const latestItemIdRef = useRef(item.id);
  const lastCommittedRef = useRef(item.content_md);

  useEffect(() => {
    if (latestItemIdRef.current !== item.id) {
      latestItemIdRef.current = item.id;
      lastCommittedRef.current = item.content_md;
      setValue(item.content_md);
      setSaveStatus('saved');
      return;
    }
    if (item.content_md !== lastCommittedRef.current && saveStatus === 'saved') {
      lastCommittedRef.current = item.content_md;
      setValue(item.content_md);
    }
  }, [item.id, item.content_md, saveStatus]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleSave = (nextText: string) => {
    setSaveStatus('saving');
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      lastCommittedRef.current = nextText;
      onSaveContent(nextText);
      setSaveStatus('saved');
      timerRef.current = null;
    }, 500);
  };

  const handleChange = (nextText: string) => {
    setValue(nextText);
    scheduleSave(nextText);
  };

  const insertMarkdownSnippet = (prefix: string, suffix = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      handleChange(
        `${value}${value && !value.endsWith('\n') ? '\n' : ''}${prefix}${placeholder}${suffix}`
      );
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || placeholder;
    const updated = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`;
    handleChange(updated);

    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  };

  const renderedHtml = useMemo(() => renderSafeMarkdown(value), [value]);

  const handleChatGPT = () => {
    openWithChatGPT({ ...item, content_md: value });
    onNotify('已開啟 ChatGPT 並帶入繁中重點整理指令', 'info');
  };

  const handleGemini = async () => {
    const copied = await copyPromptAndOpenGemini({ ...item, content_md: value });
    onNotify(
      copied
        ? '已複製整理指令並開啟 Gemini，直接貼上即可消化重點'
        : '已開啟 Gemini（剪貼簿權限受限，請手動貼上網址）',
      copied ? 'success' : 'warning'
    );
  };

  const handleNotebookLM = async () => {
    const copied = await copyUrlAndOpenNotebookLM({ ...item, content_md: value }, notebookLmUrl);
    onNotify(
      copied
        ? '已複製網址，請在 NotebookLM 新增來源貼上'
        : '已開啟 NotebookLM（請手動複製網址新增來源）',
      copied ? 'success' : 'warning'
    );
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-[border-color,box-shadow] focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)]">
      {/* Zero-API-Key AI & NotebookLM Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleChatGPT}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <Sparkles className="h-3 w-3 text-[#10a37f]" aria-hidden="true" />
            用 ChatGPT 整理
          </button>
          <button
            type="button"
            onClick={handleGemini}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <Sparkles className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
            複製指令開 Gemini
          </button>
          <button
            type="button"
            onClick={handleNotebookLM}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <BookOpen className="h-3 w-3 text-[var(--warning)]" aria-hidden="true" />
            丟進 NotebookLM
          </button>
        </div>

        <span
          aria-live="polite"
          className="text-[11px] font-medium text-[var(--text-muted)]"
        >
          {saveStatus === 'saving' ? '儲存中…' : '已自動儲存'}
        </span>
      </div>

      {/* Formatting Toolbar & Mode Segmented Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-2.5 py-1.5">
        <div className="flex items-center gap-0.5 text-[var(--text-muted)]" role="toolbar" aria-label="Markdown 格式工具">
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('## ', '', '重點標題')}
            aria-label="插入標題"
            title="標題 (H2)"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Heading2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('**', '**', '重點文字')}
            aria-label="粗體"
            title="粗體"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Bold className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('- ', '', '條列重點')}
            aria-label="項目清單"
            title="項目清單"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('- [ ] ', '', '待辦行動')}
            aria-label="核取方塊"
            title="核取方塊"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('> ', '', '摘錄金句')}
            aria-label="引言"
            title="引言"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Quote className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-xs"
          role="group"
          aria-label="編輯器檢視模式"
        >
          <button
            type="button"
            onClick={() => setMode('edit')}
            aria-pressed={mode === 'edit'}
            className={`inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
              mode === 'edit'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Edit3 className="h-3 w-3" aria-hidden="true" />
            編輯
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            aria-pressed={mode === 'preview'}
            className={`inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
              mode === 'preview'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            預覽
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            aria-pressed={mode === 'split'}
            className={`hidden h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors sm:inline-flex ${
              mode === 'split'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Columns2 className="h-3 w-3" aria-hidden="true" />
            並排
          </button>
        </div>
      </div>

      {/* Editor / Preview Area */}
      <div
        className={
          mode === 'split'
            ? 'grid min-h-[240px] grid-cols-1 divide-y divide-[var(--border-hairline)] sm:grid-cols-2 sm:divide-x sm:divide-y-0'
            : 'min-h-[220px]'
        }
      >
        {(mode === 'edit' || mode === 'split') && (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            aria-label="Markdown 消化筆記"
            placeholder="寫下你的消化筆記、重點摘錄或行動清單（支援 Markdown）…"
            className="h-full min-h-[220px] w-full resize-y bg-transparent p-3.5 font-mono text-[13px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus-visible:outline-none"
          />
        )}

        {(mode === 'preview' || mode === 'split') && (
          <div
            className="prose prose-sm digest-prose max-w-none overflow-y-auto bg-[var(--bg-subtle)]/25 p-4"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        )}
      </div>
    </div>
  );
}
