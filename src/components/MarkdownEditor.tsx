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

  // Sync external updates (e.g., after Google Sheet sync) without clobbering active edits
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
      handleChange(`${value}${value && !value.endsWith('\n') ? '\n' : ''}${prefix}${placeholder}${suffix}`);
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
    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
      {/* AI & NotebookLM zero-key shortcut bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleChatGPT}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            用 ChatGPT 整理
          </button>
          <button
            type="button"
            onClick={handleGemini}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800 transition hover:bg-indigo-100"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            複製指令開 Gemini
          </button>
          <button
            type="button"
            onClick={handleNotebookLM}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 transition hover:bg-amber-100"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-700" />
            丟進 NotebookLM
          </button>
        </div>

        <span className="text-[11px] font-medium text-slate-400">
          {saveStatus === 'saving' ? '儲存中…' : '已自動儲存'}
        </span>
      </div>

      {/* Markdown toolbar + view mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-1.5">
        <div className="flex items-center gap-0.5 text-slate-600">
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('## ', '', '重點標題')}
            className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-900"
            title="標題 (H2)"
          >
            <Heading2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('**', '**', '重點文字')}
            className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-900"
            title="粗體"
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('- ', '', '條列重點')}
            className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-900"
            title="項目清單"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('- [ ] ', '', '待辦行動')}
            className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-900"
            title="核取方塊"
          >
            <CheckSquare className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => insertMarkdownSnippet('> ', '', '摘錄金句')}
            className="rounded p-1.5 hover:bg-slate-100 hover:text-slate-900"
            title="引言"
          >
            <Quote className="h-4 w-4" />
          </button>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
              mode === 'edit'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            編輯
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
              mode === 'preview'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            預覽
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            className={`hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
              mode === 'split'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            並排
          </button>
        </div>
      </div>

      {/* Editor / Preview body */}
      <div
        className={
          mode === 'split'
            ? 'grid min-h-[240px] grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0'
            : 'min-h-[220px]'
        }
      >
        {(mode === 'edit' || mode === 'split') && (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            placeholder="寫下你的消化筆記、重點摘錄或行動清單（支援 Markdown）…"
            className="h-full min-h-[220px] w-full resize-y bg-white p-3.5 font-mono text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        )}

        {(mode === 'preview' || mode === 'split') && (
          <div
            className="prose prose-sm prose-slate max-w-none overflow-y-auto bg-slate-50/40 p-4 prose-headings:font-semibold prose-a:text-indigo-600 prose-pre:bg-slate-900"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        )}
      </div>
    </div>
  );
}
